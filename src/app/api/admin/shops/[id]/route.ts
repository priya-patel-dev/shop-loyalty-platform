import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import { DomainError, getStore } from '@/lib/db';
import { updateShopRulesSchema } from '@/lib/validation';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(['platform_admin']);
  if ('error' in auth) return auth.error;

  const { id } = await context.params;
  const store = getStore();
  try {
    const body = await req.json();
    const parsed = updateShopRulesSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid shop update.' },
        { status: 400 }
      );
    }

    const shop = await store.updateShop(id, parsed.data);
    await store.recordLog({
      shopId: shop.id,
      actorName: auth.user.name,
      actorRole: auth.user.role,
      action: 'admin_update_shop',
      success: true,
      details: `Updated shop "${shop.name}" (₹${shop.rupeesPerPoint}/pt, expiry=${shop.pointsExpiryDays ?? 'none'}, active=${shop.active})`,
    });

    return NextResponse.json({ shop });
  } catch (err) {
    if (err instanceof DomainError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Could not update shop.' }, { status: 500 });
  }
}
