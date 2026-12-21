import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import { DomainError, getStore } from '@/lib/db';
import { updateMenuOrderStatusSchema } from '@/lib/validation';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(['cashier', 'shop_owner']);
  if ('error' in auth) return auth.error;
  if (!auth.user.shopId) {
    return NextResponse.json({ error: 'Account is not assigned to a cafe.' }, { status: 403 });
  }

  const { id } = await context.params;
  const store = getStore();

  try {
    const body = await req.json();
    const parsed = updateMenuOrderStatusSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid status.' },
        { status: 400 }
      );
    }

    const order = await store.updateMenuOrderStatus(
      id,
      auth.user.shopId,
      parsed.data.status
    );

    await store.recordLog({
      shopId: auth.user.shopId,
      actorName: auth.user.name,
      actorRole: auth.user.role,
      action: 'update_menu_order',
      success: true,
      details: `Order ${order.orderCode} (Table ${order.tableNumber}) -> ${order.status}`,
    });

    return NextResponse.json({ order });
  } catch (err) {
    if (err instanceof DomainError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Could not update order status.' }, { status: 500 });
  }
}
