import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import { DomainError, getStore } from '@/lib/db';
import { createExpenseSchema } from '@/lib/validation';

export async function POST(req: NextRequest) {
  const auth = await requireRole(['platform_admin']);
  if ('error' in auth) return auth.error;

  const store = getStore();
  try {
    const body = await req.json();
    const parsed = createExpenseSchema.safeParse(body);
    if (!parsed.success || !parsed.data.shopId) {
      return NextResponse.json(
        { error: parsed.success ? 'Select a cafe for this expense.' : parsed.error.issues[0]?.message },
        { status: 400 }
      );
    }

    const expense = await store.createExpense({
      shopId: parsed.data.shopId,
      category: parsed.data.category,
      title: parsed.data.title,
      amountRupees: parsed.data.amountRupees,
      expenseDate: parsed.data.expenseDate,
      note: parsed.data.note ?? null,
      recordedById: auth.user.id,
      recordedByName: auth.user.name,
    });

    await store.recordLog({
      shopId: expense.shopId,
      actorName: auth.user.name,
      actorRole: auth.user.role,
      action: 'admin_record_expense',
      success: true,
      details: `Recorded expense "${expense.title}" — ₹${expense.amountRupees}`,
    });

    return NextResponse.json({ expense }, { status: 201 });
  } catch (err) {
    if (err instanceof DomainError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Could not record expense.' }, { status: 500 });
  }
}
