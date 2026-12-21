import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import { DomainError, getStore } from '@/lib/db';
import { updateRewardSchema } from '@/lib/validation';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(['shop_owner']);
  if ('error' in auth) return auth.error;
  if (!auth.user.shopId) {
    return NextResponse.json({ error: 'Account not assigned to a shop.' }, { status: 403 });
  }

  const { id } = await context.params;
  const store = getStore();
  try {
    const body = await req.json();
    const parsed = updateRewardSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid reward update.' },
        { status: 400 }
      );
    }

    const reward = await store.updateReward(id, auth.user.shopId, parsed.data);
    await store.recordLog({
      shopId: auth.user.shopId,
      actorName: auth.user.name,
      actorRole: auth.user.role,
      action: 'update_reward',
      success: true,
      details: `Updated reward "${reward.title}" (${reward.pointsCost} pts, active=${reward.active})`,
    });

    return NextResponse.json({ reward });
  } catch (err) {
    if (err instanceof DomainError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Could not update reward.' }, { status: 500 });
  }
}
