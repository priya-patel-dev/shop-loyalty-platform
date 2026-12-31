import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getStore } from '@/lib/db';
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

const DEV_FALLBACK_SECRET =
  'dev-only-loyalty-session-secret-replace-in-production-9f8e7d6c';

export function getSessionTtlSeconds(role: UserRole): number {
  if (role === 'platform_admin') return 60 * 60 * 12; // 12 hours
  if (role === 'shop_owner' || role === 'cashier') return 60 * 60 * 24; // 24 hours
  return 60 * 60 * 24 * 7; // 7 days for customers
}

function getSecret(): string {
  const secret = process.env.SESSION_SECRET?.trim();
  if (secret && secret.length >= 32) {
    return secret;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'SESSION_SECRET environment variable must be set to a random string of at least 32 characters in production.'
    );
  }
  return secret || DEV_FALLBACK_SECRET;
}

interface SessionPayload {
  user: SessionUser;
  exp: number;
}

export function signSessionToken(user: SessionUser): string {
  const ttl = getSessionTtlSeconds(user.role);
  const payload: SessionPayload = {
    user,
    exp: Math.floor(Date.now() / 1000) + ttl,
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

  let secret: string;
  try {
    secret = getSecret();
  } catch (err) {
    console.error('Session secret misconfiguration:', err);
    return null;
  }

  const expectedSig = crypto
    .createHmac('sha256', secret)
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

  // Fallback check across role cookies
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
    maxAge: getSessionTtlSeconds(user.role),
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
    if (!user || user.role !== role) continue;

    // Immediately enforce staff deactivation even if cookie TTL has not expired
    if (role !== 'customer') {
      const store = getStore();
      const staff = await store.getStaffById(user.id);
      if (!staff || !staff.active || staff.role !== role) {
        return {
          error: NextResponse.json(
            { error: 'Session is no longer active. Please sign in again.' },
            { status: 401 }
          ),
        };
      }
      return {
        user: {
          ...user,
          shopId: staff.shopId,
          shopName: staff.shopName ?? user.shopName,
        },
      };
    }

    return { user };
  }

  return {
    error: NextResponse.json(
      { error: 'Authentication required. Please sign in to this portal.' },
      { status: 401 }
    ),
  };
}
