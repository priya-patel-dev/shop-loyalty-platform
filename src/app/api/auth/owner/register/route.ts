import { NextRequest, NextResponse } from 'next/server';
import { hashPassword } from '@/lib/auth/password';
import { requireRole } from '@/lib/auth/session';
import { DomainError, getStore } from '@/lib/db';
import { ownerOnboardSchema } from '@/lib/validation';

// Only Platform Admin can onboard new cafes and owner accounts.
export async function POST(req: NextRequest) {
  const auth = await requireRole(['platform_admin']);
  if ('error' in auth) return auth.error;

  const store = getStore();
  try {
    const body = await req.json();
    const parsed = ownerOnboardSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Please check your onboarding details.' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const result = await store.createShop({
      name: d.cafeName,
      rupeesPerPoint: d.rupeesPerPoint,
      pointsExpiryDays: d.pointsExpiryDays,
      defaultRewardTitle: d.defaultRewardTitle,
      defaultRewardPointsCost: d.defaultRewardPointsCost,
      defaultRewardCostRupees: d.defaultRewardCostRupees,
      owner: {
        name: d.ownerName,
        email: d.ownerEmail,
        passwordHash: hashPassword(d.ownerPassword),
      },
    });

    if (!result.owner) {
      return NextResponse.json(
        { error: 'Could not create owner account.' },
        { status: 500 }
      );
    }

    await store.recordLog({
      shopId: result.shop.id,
      actorName: auth.user.name,
      actorRole: auth.user.role,
      action: 'admin_create_owner',
      success: true,
      details: `Admin onboarded cafe "${result.shop.name}" with owner (${result.owner.email})`,
    });

    return NextResponse.json(
      { shop: result.shop, reward: result.reward, owner: result.owner },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof DomainError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error('owner register error:', err);
    return NextResponse.json(
      { error: 'Could not onboard cafe right now. Please try again.' },
      { status: 500 }
    );
  }
}
