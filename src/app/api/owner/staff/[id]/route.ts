import { NextRequest, NextResponse } from 'next/server';
import { hashPassword } from '@/lib/auth/password';
import { requireRole } from '@/lib/auth/session';
import { DomainError, getStore } from '@/lib/db';
import { updateStaffSchema } from '@/lib/validation';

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
    const parsed = updateStaffSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid staff update.' },
        { status: 400 }
      );
    }

    const staff = await store.updateStaff(id, auth.user.shopId, {
      name: parsed.data.name,
      active: parsed.data.active,
      passwordHash: parsed.data.password ? hashPassword(parsed.data.password) : undefined,
    });

    await store.recordLog({
      shopId: auth.user.shopId,
      actorName: auth.user.name,
      actorRole: auth.user.role,
      action: 'update_cashier',
      success: true,
      details: `Updated cashier ${staff.name} (active=${staff.active})`,
    });

    return NextResponse.json({ staff });
  } catch (err) {
    if (err instanceof DomainError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Could not update cashier.' }, { status: 500 });
  }
}
