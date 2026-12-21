import { NextRequest, NextResponse } from 'next/server';
import { clearSessionCookie } from '@/lib/auth/session';
import type { UserRole } from '@/lib/types';

const VALID_ROLES: UserRole[] = ['customer', 'cashier', 'shop_owner', 'platform_admin'];

export async function POST(req: NextRequest) {
  let role: UserRole | undefined;
  try {
    const body = await req.json();
    if (body?.role && VALID_ROLES.includes(body.role)) {
      role = body.role;
    }
  } catch {
    // Empty body clears all sessions
  }
  const res = NextResponse.json({ ok: true });
  return clearSessionCookie(res, role);
}
