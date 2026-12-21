import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import { DomainError, getStore } from '@/lib/db';
import { matchFoodAesthetic, parseQuickMenuInput } from '@/lib/menu-catalog';
import { bulkGenerateMenuSchema, createMenuItemSchema } from '@/lib/validation';

export async function GET() {
  const auth = await requireRole(['shop_owner']);
  if ('error' in auth) return auth.error;
  if (!auth.user.shopId) {
    return NextResponse.json({ error: 'Account not assigned to a cafe.' }, { status: 403 });
  }

  const store = getStore();
  const [shop, menuItems] = await Promise.all([
    store.getShopById(auth.user.shopId),
    store.listMenuItems(auth.user.shopId, false),
  ]);

  return NextResponse.json({ shop, menuItems });
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(['shop_owner']);
  if ('error' in auth) return auth.error;
  if (!auth.user.shopId) {
    return NextResponse.json({ error: 'Account not assigned to a cafe.' }, { status: 403 });
  }

  const store = getStore();
  try {
    const body = await req.json();

    // Mode A: Quick / Bulk Magic Generator from list of item names
    if (typeof body?.rawInput === 'string') {
      const parsed = bulkGenerateMenuSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || 'Enter at least one dish name.' },
          { status: 400 }
        );
      }

      const drafts = parseQuickMenuInput(parsed.data.rawInput);
      if (drafts.length === 0) {
        return NextResponse.json(
          { error: 'Could not find valid item names. Enter dish names separated by commas or new lines.' },
          { status: 400 }
        );
      }

      const menuItems = await store.bulkCreateMenuItems(
        auth.user.shopId,
        drafts,
        parsed.data.replaceExisting
      );

      await store.recordLog({
        shopId: auth.user.shopId,
        actorName: auth.user.name,
        actorRole: auth.user.role,
        action: 'generate_3d_menu',
        success: true,
        details: `Generated ${drafts.length} 3D menu item(s): ${drafts.map((d) => d.name).join(', ')}`,
      });

      return NextResponse.json({ addedCount: drafts.length, menuItems }, { status: 201 });
    }

    // Mode B: Single detailed item creation (auto-fills missing image/category/description/price)
    const parsed = createMenuItemSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid menu item details.' },
        { status: 400 }
      );
    }

    const preset = matchFoodAesthetic(parsed.data.name);
    const item = await store.createMenuItem({
      shopId: auth.user.shopId,
      name: parsed.data.name,
      category: parsed.data.category || preset.category,
      description: parsed.data.description || preset.description,
      priceRupees: parsed.data.priceRupees ?? preset.defaultPriceRupees,
      imageUrl: parsed.data.imageUrl || preset.imageUrl,
      dietary: parsed.data.dietary || preset.dietary,
      badge: parsed.data.badge === undefined ? preset.badge : parsed.data.badge,
    });

    await store.recordLog({
      shopId: auth.user.shopId,
      actorName: auth.user.name,
      actorRole: auth.user.role,
      action: 'create_menu_item',
      success: true,
      details: `Added "${item.name}" (₹${item.priceRupees}) to 3D Digital Menu`,
    });

    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    if (err instanceof DomainError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Could not save menu item.' }, { status: 500 });
  }
}
