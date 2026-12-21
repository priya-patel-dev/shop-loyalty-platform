import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import { DomainError, getStore } from '@/lib/db';

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(['platform_admin']);
  if ('error' in auth) return auth.error;

  const { id } = await context.params;
  const store = getStore();
  try {
    await store.deleteExpense(id, null);
    await store.recordLog({
      shopId: null,
      actorName: auth.user.name,
      actorRole: auth.user.role,
      action: 'admin_delete_expense',
      success: true,
      details: `Deleted cafe expense entry ${id}`,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof DomainError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Could not delete expense.' }, { status: 500 });
  }
}
