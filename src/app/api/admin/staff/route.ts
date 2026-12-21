import { NextRequest, NextResponse } from 'next/server';
import { hashPassword } from '@/lib/auth/password';
import { requireRole } from '@/lib/auth/session';
import { DomainError, getStore } from '@/lib/db';
import { createStaffSchema } from '@/lib/validation';

export async function POST(req: NextRequest) {
  const auth = await requireRole(['platform_admin']);
  if ('error' in auth) return auth.error;

  const store = getStore();
  try {
    const body = await req.json();
    const parsed = createStaffSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid staff details.' },
        { status: 400 }
      );
    }

    if (!parsed.data.shopId) {
      return NextResponse.json({ error: 'Select a shop for this staff member.' }, { status: 400 });
    }

    const role = parsed.data.role || 'cashier';
    const staff = await store.createStaff({
      shopId: parsed.data.shopId,
      name: parsed.data.name,
      email: parsed.data.email,
      passwordHash: hashPassword(parsed.data.password),
      role,
    });

    await store.recordLog({
      shopId: staff.shopId,
      actorName: auth.user.name,
      actorRole: auth.user.role,
      action: 'admin_create_staff',
      success: true,
      details: `Created ${staff.role} ${staff.name} (${staff.email})`,
    });

    return NextResponse.json({ staff }, { status: 201 });
  } catch (err) {
    if (err instanceof DomainError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: 'Could not create staff.' }, { status: 500 });
  }
}
