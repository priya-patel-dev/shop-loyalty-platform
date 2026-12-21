import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import { DomainError, getStore } from '@/lib/db';
import { updateShopRulesSchema } from '@/lib/validation';

export async function PATCH(req: NextRequest) {
  const auth = await requireRole(['shop_owner']);
  if ('error' in auth) return auth.error;
  if (!auth.user.shopId) {
    return NextResponse.json({ error: 'Account not assigned to a shop.' }, { status: 403 });
  }

  const store = getStore();
  try {
    const body = await req.json();
    const parsed = updateShopRulesSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid rule values.' },
        { status: 400 }
      );
    }

    const shop = await store.updateShop(auth.user.shopId, {
      rupeesPerPoint: parsed.data.rupeesPerPoint,
      pointsExpiryDays: parsed.data.pointsExpiryDays,
    });

    await store.recordLog({
      shopId: auth.user.shopId,
      actorName: auth.user.name,
      actorRole: auth.user.role,
      action: 'update_shop_rules',
      success: true,
      details: `Updated rules: 1 pt per ₹${shop.rupeesPerPoint}, expiry ${
        shop.pointsExpiryDays ? `${shop.pointsExpiryDays} days` : 'never'
      }`,
    });

    return NextResponse.json({ shop });
  } catch (err) {
    if (err instanceof DomainError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Unable to update rules.' }, { status: 500 });
  }
}
