import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from '@/lib/auth/session';
import { getStore } from '@/lib/db';
import { isDevOtpMode } from '@/lib/otp/msg91';
import type { UserRole } from '@/lib/types';

const VALID_ROLES: UserRole[] = ['customer', 'cashier', 'shop_owner', 'platform_admin'];

export async function GET(req: NextRequest) {
  const roleParam = req.nextUrl.searchParams.get('role') as UserRole | null;
  const preferredRole =
    roleParam && VALID_ROLES.includes(roleParam) ? roleParam : undefined;

  const user = await getServerSession(preferredRole);
  const store = getStore();
  const exposeDiagnostics =
    user?.role === 'platform_admin' || process.env.NODE_ENV !== 'production';

  return NextResponse.json({
    user,
    ...(exposeDiagnostics
      ? { driver: store.driver, devOtpMode: isDevOtpMode() }
      : {}),
  });
}
