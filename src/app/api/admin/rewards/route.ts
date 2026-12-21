import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import { DomainError, getStore } from '@/lib/db';
import { createRewardSchema } from '@/lib/validation';

export async function POST(req: NextRequest) {
  const auth = await requireRole(['platform_admin']);
  if ('error' in auth) return auth.error;

  const store = getStore();
  try {
    const body = await req.json();
    const parsed = createRewardSchema.safeParse(body);
    if (!parsed.success || !parsed.data.shopId) {
      return NextResponse.json(
        { error: parsed.success ? 'Select a cafe for this reward.' : parsed.error.issues[0]?.message },
        { status: 400 }
      );
    }

    const reward = await store.createReward({
      shopId: parsed.data.shopId,
      title: parsed.data.title,
      description: parsed.data.description,
      pointsCost: parsed.data.pointsCost,
      costRupees: parsed.data.costRupees,
    });

    await store.recordLog({
      shopId: reward.shopId,
      actorName: auth.user.name,
      actorRole: auth.user.role,
      action: 'admin_create_reward',
      success: true,
      details: `Added reward "${reward.title}" (${reward.pointsCost} pts, ₹${reward.costRupees} cost)`,
    });

    return NextResponse.json({ reward }, { status: 201 });
  } catch (err) {
    if (err instanceof DomainError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Could not create reward.' }, { status: 500 });
  }
}
