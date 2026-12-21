import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import { DomainError, getStore } from '@/lib/db';

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(['shop_owner']);
  if ('error' in auth) return auth.error;
  if (!auth.user.shopId) {
    return NextResponse.json({ error: 'Account not assigned to a cafe.' }, { status: 403 });
  }

  const { id } = await context.params;
  const store = getStore();
  try {
    await store.deleteExpense(id, auth.user.shopId);
    await store.recordLog({
      shopId: auth.user.shopId,
      actorName: auth.user.name,
      actorRole: auth.user.role,
      action: 'delete_expense',
      success: true,
      details: `Removed cafe expense entry ${id}`,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof DomainError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Could not delete expense.' }, { status: 500 });
  }
}
