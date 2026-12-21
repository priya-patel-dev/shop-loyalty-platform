import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import { DomainError, getStore } from '@/lib/db';
import { createExpenseSchema } from '@/lib/validation';

export async function POST(req: NextRequest) {
  const auth = await requireRole(['shop_owner']);
  if ('error' in auth) return auth.error;
  if (!auth.user.shopId) {
    return NextResponse.json({ error: 'Account not assigned to a cafe.' }, { status: 403 });
  }

  const store = getStore();
  try {
    const body = await req.json();
    const parsed = createExpenseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid expense details.' },
        { status: 400 }
      );
    }

    const expense = await store.createExpense({
      shopId: auth.user.shopId,
      category: parsed.data.category,
      title: parsed.data.title,
      amountRupees: parsed.data.amountRupees,
      expenseDate: parsed.data.expenseDate,
      note: parsed.data.note ?? null,
      recordedById: auth.user.id,
      recordedByName: auth.user.name,
    });

    await store.recordLog({
      shopId: auth.user.shopId,
      actorName: auth.user.name,
      actorRole: auth.user.role,
      action: 'record_expense',
      success: true,
      details: `Recorded cafe expense "${expense.title}" (${expense.category}) — ₹${expense.amountRupees}`,
    });

    return NextResponse.json({ expense }, { status: 201 });
  } catch (err) {
    if (err instanceof DomainError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Could not save expense.' }, { status: 500 });
  }
}
