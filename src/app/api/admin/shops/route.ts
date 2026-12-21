import { NextRequest, NextResponse } from 'next/server';
import { hashPassword } from '@/lib/auth/password';
import { requireRole } from '@/lib/auth/session';
import { DomainError, getStore } from '@/lib/db';
import { createShopSchema } from '@/lib/validation';

export async function POST(req: NextRequest) {
  const auth = await requireRole(['platform_admin']);
  if ('error' in auth) return auth.error;

  const store = getStore();
  try {
    const body = await req.json();
    const parsed = createShopSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid cafe details.' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const owner =
      d.ownerName && d.ownerEmail && d.ownerPassword
        ? {
            name: d.ownerName,
            email: d.ownerEmail,
            passwordHash: hashPassword(d.ownerPassword),
          }
        : undefined;

    const result = await store.createShop({
      name: d.name,
      rupeesPerPoint: d.rupeesPerPoint,
      pointsExpiryDays: d.pointsExpiryDays,
      defaultRewardTitle: d.defaultRewardTitle,
      defaultRewardPointsCost: d.defaultRewardPointsCost,
      defaultRewardCostRupees: d.defaultRewardCostRupees,
      owner,
    });

    await store.recordLog({
      shopId: result.shop.id,
      actorName: auth.user.name,
      actorRole: auth.user.role,
      action: 'create_shop',
      success: true,
      details: `Onboarded cafe "${result.shop.name}" (1 pt / ₹${result.shop.rupeesPerPoint})`,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof DomainError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Could not create cafe.' }, { status: 500 });
  }
}
