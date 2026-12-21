import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import { DomainError, getStore } from '@/lib/db';
import { createRewardSchema } from '@/lib/validation';

export async function POST(req: NextRequest) {
  const auth = await requireRole(['shop_owner']);
  if ('error' in auth) return auth.error;
  if (!auth.user.shopId) {
    return NextResponse.json({ error: 'Account not assigned to a shop.' }, { status: 403 });
  }

  const store = getStore();
  try {
    const body = await req.json();
    const parsed = createRewardSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid reward fields.' },
        { status: 400 }
      );
    }

    const reward = await store.createReward({
      shopId: auth.user.shopId,
      title: parsed.data.title,
      description: parsed.data.description,
      pointsCost: parsed.data.pointsCost,
      costRupees: parsed.data.costRupees,
    });

    await store.recordLog({
      shopId: auth.user.shopId,
      actorName: auth.user.name,
      actorRole: auth.user.role,
      action: 'create_reward',
      success: true,
      details: `Created reward "${reward.title}" (${reward.pointsCost} pts, ₹${reward.costRupees} cost)`,
    });

    return NextResponse.json({ reward }, { status: 201 });
  } catch (err) {
    if (err instanceof DomainError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Could not create reward.' }, { status: 500 });
  }
}
