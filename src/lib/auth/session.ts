import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import type { SessionUser, UserRole } from '@/lib/types';

export const SESSION_COOKIE_BY_ROLE: Record<UserRole, string> = {
  customer: 'loyalty_session_customer',
  cashier: 'loyalty_session_cashier',
  shop_owner: 'loyalty_session_owner',
  platform_admin: 'loyalty_session_admin',
};

const ALL_SESSION_COOKIES = [
  ...Object.values(SESSION_COOKIE_BY_ROLE),
  'loyalty_session', // legacy cookie cleanup
];

const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

function getSecret(): string {
  return (
    process.env.SESSION_SECRET ||
    'dev-only-loyalty-session-secret-replace-in-production-9f8e7d6c'
  );
}

interface SessionPayload {
  user: SessionUser;
  exp: number;
}

export function signSessionToken(user: SessionUser): string {
  const payload: SessionPayload = {
    user,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSecret())
    .update(data)
    .digest('base64url');
  return `${data}.${sig}`;
}

export function verifySessionToken(token: string | undefined | null): SessionUser | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSecret())
    .update(data)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed.user;
  } catch {
    return null;
  }
}

export async function getServerSession(preferredRole?: UserRole): Promise<SessionUser | null> {
  const cookieStore = await cookies();

  if (preferredRole) {
    const token = cookieStore.get(SESSION_COOKIE_BY_ROLE[preferredRole])?.value;
    const user = verifySessionToken(token);
    if (user && user.role === preferredRole) return user;
    return null;
  }

  // Fallback for landing page: check each role cookie in order
  for (const role of ['customer', 'cashier', 'shop_owner', 'platform_admin'] as UserRole[]) {
    const token = cookieStore.get(SESSION_COOKIE_BY_ROLE[role])?.value;
    const user = verifySessionToken(token);
    if (user && user.role === role) return user;
  }

  return null;
}

export function attachSessionCookie(res: NextResponse, user: SessionUser): NextResponse {
  const token = signSessionToken(user);
  const cookieName = SESSION_COOKIE_BY_ROLE[user.role];
  res.cookies.set(cookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });
  return res;
}

export function clearSessionCookie(res: NextResponse, role?: UserRole): NextResponse {
  const names = role ? [SESSION_COOKIE_BY_ROLE[role]] : ALL_SESSION_COOKIES;
  for (const name of names) {
    res.cookies.set(name, '', {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 0,
    });
  }
  return res;
}

export async function requireRole(
  allowedRoles: UserRole[]
): Promise<{ user: SessionUser } | { error: NextResponse }> {
  const cookieStore = await cookies();

  for (const role of allowedRoles) {
    const token = cookieStore.get(SESSION_COOKIE_BY_ROLE[role])?.value;
    const user = verifySessionToken(token);
    if (user && user.role === role) {
      return { user };
    }
  }

  return {
    error: NextResponse.json(
      { error: 'Authentication required. Please sign in to this portal.' },
      { status: 401 }
    ),
  };
}
