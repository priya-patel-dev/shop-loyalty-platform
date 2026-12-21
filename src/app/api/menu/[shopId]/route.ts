import { NextRequest, NextResponse } from 'next/server';
import { getStore } from '@/lib/db';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ shopId: string }> }
) {
  const { shopId } = await context.params;
  const store = getStore();
  const shop = await store.getShopById(shopId);
  if (!shop || !shop.active) {
    return NextResponse.json({ error: 'Cafe not found.' }, { status: 404 });
  }

  const [menuItems, rewards] = await Promise.all([
    store.listMenuItems(shopId, true),
    store.listRewards(shopId, false),
  ]);

  return NextResponse.json({ shop, menuItems, rewards });
}
