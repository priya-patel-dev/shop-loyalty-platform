import { NextRequest, NextResponse } from 'next/server';
import { hashPassword } from '@/lib/auth/password';
import { attachSessionCookie } from '@/lib/auth/session';
import { DomainError, getStore } from '@/lib/db';
import { ownerOnboardSchema } from '@/lib/validation';

export async function POST(req: NextRequest) {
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
      actorName: result.owner.name,
      actorRole: 'shop_owner',
      action: 'owner_self_onboard',
      success: true,
      details: `New cafe owner onboarded "${result.shop.name}" (${result.owner.email})`,
    });

    const sessionUser = {
      id: result.owner.id,
      role: result.owner.role,
      name: result.owner.name,
      shopId: result.shop.id,
      shopName: result.shop.name,
      email: result.owner.email,
    };

    const res = NextResponse.json(
      { user: sessionUser, shop: result.shop, reward: result.reward },
      { status: 201 }
    );
    return attachSessionCookie(res, sessionUser);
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
