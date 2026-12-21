import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import { DomainError, getStore } from '@/lib/db';
import { updateMenuItemSchema } from '@/lib/validation';

export async function PATCH(
  req: NextRequest,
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
    const body = await req.json();
    const parsed = updateMenuItemSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid menu update.' },
        { status: 400 }
      );
    }

    const item = await store.updateMenuItem(id, auth.user.shopId, parsed.data);
    return NextResponse.json({ item });
  } catch (err) {
    if (err instanceof DomainError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Could not update menu item.' }, { status: 500 });
  }
}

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
    await store.deleteMenuItem(id, auth.user.shopId);
    await store.recordLog({
      shopId: auth.user.shopId,
      actorName: auth.user.name,
      actorRole: auth.user.role,
      action: 'delete_menu_item',
      success: true,
      details: `Removed menu item ${id}`,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof DomainError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Could not delete menu item.' }, { status: 500 });
  }
}
