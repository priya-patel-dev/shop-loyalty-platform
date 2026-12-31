import { NextRequest, NextResponse } from 'next/server';
import { verifyPassword } from '@/lib/auth/password';
import { attachSessionCookie } from '@/lib/auth/session';
import { getStore } from '@/lib/db';
import { verifySameOrigin } from '@/lib/security/csrf';
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit';
import { staffLoginSchema } from '@/lib/validation';

const ROLE_PORTAL_NAME: Record<string, string> = {
  cashier: 'Staff (Cashier)',
  shop_owner: 'Shop Owner',
  platform_admin: 'Platform Admin',
};

export async function POST(req: NextRequest) {
  const csrfErr = verifySameOrigin(req);
  if (csrfErr) return csrfErr;

  const ip = getClientIp(req);
  const ipLimit = checkRateLimit({
    key: `staff_login:ip:${ip}`,
    limit: 20,
    windowMs: 5 * 60_000,
  });
  if (ipLimit) return ipLimit;

  try {
    const body = await req.json();
    const parsed = staffLoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid credentials.' },
        { status: 400 }
      );
    }

    const emailLimit = checkRateLimit({
      key: `staff_login:email:${parsed.data.email}`,
      limit: 10,
      windowMs: 5 * 60_000,
    });
    if (emailLimit) return emailLimit;

    const store = getStore();
    const staff = await store.getStaffByEmail(parsed.data.email);

    if (!staff || !verifyPassword(parsed.data.password, staff.passwordHash)) {
      await store.recordLog({
        shopId: staff?.shopId ?? null,
        actorName: parsed.data.email,
        actorRole: staff?.role ?? 'unknown',
        action: 'staff_login',
        success: false,
        details: `Failed login attempt for ${parsed.data.email}`,
      });
      return NextResponse.json({ error: 'Invalid username/email or password.' }, { status: 401 });
    }

    // Strict separation: Admin accounts can ONLY sign in via the private /admin/login portal
    const portal = parsed.data.portal ?? (parsed.data.expectedRole === 'platform_admin' ? 'admin' : 'partner');
    if (portal === 'admin' && staff.role !== 'platform_admin') {
      await store.recordLog({
        shopId: staff.shopId,
        actorName: staff.name,
        actorRole: staff.role,
        action: 'admin_login_blocked',
        success: false,
        details: `Blocked non-admin account ${staff.email} on /admin/login`,
      });
      return NextResponse.json({ error: 'Invalid admin credentials.' }, { status: 401 });
    }
    if (portal !== 'admin' && staff.role === 'platform_admin') {
      return NextResponse.json({ error: 'Invalid username/email or password.' }, { status: 401 });
    }

    if (parsed.data.expectedRole && staff.role !== parsed.data.expectedRole) {
      return NextResponse.json(
        {
          error: `This account is a ${ROLE_PORTAL_NAME[staff.role]} login. Please switch to the ${ROLE_PORTAL_NAME[staff.role]} tab to sign in.`,
          suggestedRole: staff.role,
        },
        { status: 403 }
      );
    }

    if (!staff.active) {
      await store.recordLog({
        shopId: staff.shopId,
        actorName: staff.name,
        actorRole: staff.role,
        action: 'staff_login',
        success: false,
        details: `Blocked login for deactivated staff account ${staff.email}`,
      });
      return NextResponse.json(
        { error: 'This account has been deactivated. Contact your cafe owner or admin.' },
        { status: 403 }
      );
    }

    const sessionUser = {
      id: staff.id,
      role: staff.role,
      name: staff.name,
      shopId: staff.shopId,
      shopName: staff.shopName ?? null,
      email: staff.email,
    };

    await store.recordLog({
      shopId: staff.shopId,
      actorName: staff.name,
      actorRole: staff.role,
      action: 'staff_login',
      success: true,
      details: `${ROLE_PORTAL_NAME[staff.role]} signed in${staff.shopName ? ` at ${staff.shopName}` : ''}`,
    });

    const res = NextResponse.json({ user: sessionUser });
    return attachSessionCookie(res, sessionUser);
  } catch (err) {
    console.error('staff-login error:', err);
    return NextResponse.json({ error: 'Unable to sign in right now.' }, { status: 500 });
  }
}
