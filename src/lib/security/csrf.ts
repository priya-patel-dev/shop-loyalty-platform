import { NextRequest, NextResponse } from 'next/server';

/**
 * Defense-in-depth CSRF Origin verification for state-changing requests.
 * Rejects browser requests whose Origin header does not match the request Host.
 */
export function verifySameOrigin(req: NextRequest): NextResponse | null {
  const origin = req.headers.get('origin');
  if (!origin) return null; // Non-browser / same-origin clients that omit Origin

  try {
    const originHost = new URL(origin).host.toLowerCase();
    const expectedHost = (
      req.headers.get('x-forwarded-host')?.split(',')[0]?.trim() ||
      req.headers.get('host') ||
      ''
    ).toLowerCase();

    if (!expectedHost || originHost !== expectedHost) {
      return NextResponse.json(
        { error: 'Cross-origin request rejected.' },
        { status: 403 }
      );
    }
    return null;
  } catch {
    return NextResponse.json({ error: 'Invalid Origin header.' }, { status: 403 });
  }
}

export { escapeHtml, isSafeHttpUrl } from '@/lib/security/sanitize';
