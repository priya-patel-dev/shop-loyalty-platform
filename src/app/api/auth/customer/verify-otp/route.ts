import { NextRequest, NextResponse } from 'next/server';
import { generateQrCodeId, hashOtp } from '@/lib/auth/password';
import { attachSessionCookie } from '@/lib/auth/session';
import { DomainError, getStore } from '@/lib/db';
import { verifySameOrigin } from '@/lib/security/csrf';
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit';
import { customerVerifyOtpSchema } from '@/lib/validation';

export async function POST(req: NextRequest) {
  const csrfErr = verifySameOrigin(req);
  if (csrfErr) return csrfErr;

  const ip = getClientIp(req);
  const ipLimit = checkRateLimit({
    key: `cust_verify_otp:ip:${ip}`,
    limit: 20,
    windowMs: 10 * 60_000,
  });
  if (ipLimit) return ipLimit;

  try {
    const body = await req.json();
    const parsed = customerVerifyOtpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid verification input.' },
        { status: 400 }
      );
    }

    const { mobileNumber, otp, name, consentAccepted } = parsed.data;
    const store = getStore();
    const existing = await store.getCustomerByMobile(mobileNumber);

    if (!existing) {
      if (!name || name.trim().length < 2) {
        return NextResponse.json(
          { error: 'Please enter your full name to complete sign-up.' },
          { status: 400 }
        );
      }
      if (!consentAccepted) {
        return NextResponse.json(
          { error: 'Please accept the Terms & Data Protection notice to create your loyalty card.' },
          { status: 400 }
        );
      }
    }

    const codeHash = hashOtp(otp, `customer_auth:${mobileNumber}`);
    await store.verifyAndConsumeOtp({
      purpose: 'customer_auth',
      mobileNumber,
      codeHash,
    });

    const customer =
      existing ||
      (await store.createCustomer({
        name: name!.trim(),
        mobileNumber,
        qrCodeId: generateQrCodeId(),
      }));

    await store.recordLog({
      shopId: null,
      actorName: customer.name,
      actorRole: 'customer',
      action: existing ? 'customer_login' : 'customer_signup',
      success: true,
      details: existing
        ? `Customer ${customer.qrCodeId} signed in`
        : `New customer ${customer.qrCodeId} registered with consent`,
    });

    const sessionUser = {
      id: customer.id,
      role: 'customer' as const,
      name: customer.name,
      shopId: null,
      qrCodeId: customer.qrCodeId,
      mobileNumber: customer.mobileNumber,
    };

    const res = NextResponse.json({ user: sessionUser, customer });
    return attachSessionCookie(res, sessionUser);
  } catch (err) {
    if (err instanceof DomainError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    console.error('customer/verify-otp error:', err);
    return NextResponse.json({ error: 'Verification failed.' }, { status: 500 });
  }
}
