import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { DomainError, getStore } from '@/lib/db';
import { verifySameOrigin } from '@/lib/security/csrf';
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit';
import { createMenuOrderSchema } from '@/lib/validation';
import type { MenuOrderItem } from '@/lib/types';

function makeOrderCode(): string {
  const num = crypto.randomInt(1000, 9999);
  const tag = crypto.randomBytes(1).toString('hex').toUpperCase();
  return `ORD-${tag}${num}`;
}

/**
 * Public status lookup for a guest's single placed order.
 * Only returns the matching order ID + shop ID so other guests' orders stay private.
 */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ shopId: string }> }
) {
  const { shopId } = await context.params;
  const orderId = req.nextUrl.searchParams.get('orderId')?.trim();
  if (!orderId) {
    return NextResponse.json({ error: 'orderId is required.' }, { status: 400 });
  }
  const store = getStore();
  const order = await store.getMenuOrderById(orderId, shopId);
  if (!order) {
    return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
  }
  return NextResponse.json({
    order: {
      id: order.id,
      orderCode: order.orderCode,
      tableNumber: order.tableNumber,
      items: order.items,
      totalRupees: order.totalRupees,
      status: order.status,
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
    },
  });
}

/**
 * Public endpoint allowing any guest scanning the Table Menu QR (no login required)
 * to place an order straight from the 3D digital menu.
 * Totals are always calculated server-side from current menu prices.
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ shopId: string }> }
) {
  const csrfErr = verifySameOrigin(req);
  if (csrfErr) return csrfErr;

  const { shopId } = await context.params;
  const ip = getClientIp(req);
  const orderLimit = checkRateLimit({
    key: `place_order:${shopId}:${ip}`,
    limit: 10,
    windowMs: 5 * 60_000,
  });
  if (orderLimit) return orderLimit;

  const store = getStore();

  try {
    const shop = await store.getShopById(shopId);
    if (!shop || !shop.active) {
      return NextResponse.json({ error: 'This cafe is currently unavailable.' }, { status: 404 });
    }

    const body = await req.json();
    const parsed = createMenuOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid order details.' },
        { status: 400 }
      );
    }

    const availableMenu = await store.listMenuItems(shopId, true);
    const byId = new Map(availableMenu.map((m) => [m.id, m]));

    // Aggregate duplicate menuItemId lines so clients cannot multiply quantity limits
    const aggregated = new Map<string, number>();
    for (const line of parsed.data.items) {
      const nextQty = (aggregated.get(line.menuItemId) || 0) + line.quantity;
      if (nextQty > 50) {
        return NextResponse.json(
          { error: 'Maximum 50 units per item allowed in a single order.' },
          { status: 400 }
        );
      }
      aggregated.set(line.menuItemId, nextQty);
    }

    const resolvedItems: MenuOrderItem[] = [];
    let totalRupees = 0;

    for (const [menuItemId, quantity] of aggregated.entries()) {
      const item = byId.get(menuItemId);
      if (!item) {
        return NextResponse.json(
          { error: 'One or more selected items are no longer available. Please refresh the menu.' },
          { status: 400 }
        );
      }
      resolvedItems.push({
        menuItemId: item.id,
        name: item.name,
        priceRupees: item.priceRupees,
        quantity,
        imageUrl: item.imageUrl,
      });
      totalRupees += item.priceRupees * quantity;
    }

    if (totalRupees > 100000) {
      return NextResponse.json(
        { error: 'Order total exceeds maximum allowed amount. Please order at the counter.' },
        { status: 400 }
      );
    }

    const order = await store.createMenuOrder({
      shopId,
      orderCode: makeOrderCode(),
      customerName: parsed.data.customerName,
      tableNumber: parsed.data.tableNumber,
      mobileNumber: parsed.data.mobileNumber || null,
      note: parsed.data.note || null,
      items: resolvedItems,
      totalRupees: Math.round(totalRupees * 100) / 100,
    });

    await store.recordLog({
      shopId,
      actorName: parsed.data.customerName,
      actorRole: 'guest',
      action: 'place_menu_order',
      success: true,
      details: `Order ${order.orderCode} for Table ${order.tableNumber} — ${resolvedItems.length} item(s), ₹${order.totalRupees}`,
    });

    return NextResponse.json({ order }, { status: 201 });
  } catch (err) {
    if (err instanceof DomainError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error('menu order error:', err);
    return NextResponse.json({ error: 'Could not place order right now.' }, { status: 500 });
  }
}
