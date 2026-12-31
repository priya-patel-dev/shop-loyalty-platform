import { NextRequest, NextResponse } from 'next/server';
import { hashOtp } from '@/lib/auth/password';
import { requireRole } from '@/lib/auth/session';
import { DomainError, getStore } from '@/lib/db';
import { verifySameOrigin } from '@/lib/security/csrf';
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit';
import { redeemConfirmSchema } from '@/lib/validation';

export async function POST(req: NextRequest) {
  const csrfErr = verifySameOrigin(req);
  if (csrfErr) return csrfErr;

  const auth = await requireRole(['cashier']);
  if ('error' in auth) return auth.error;
  if (!auth.user.shopId) {
    return NextResponse.json({ error: 'Account is not assigned to a shop.' }, { status: 403 });
  }

  const limitRes = checkRateLimit({
    key: `redeem_confirm:${auth.user.id}:${getClientIp(req)}`,
    limit: 20,
    windowMs: 5 * 60_000,
  });
  if (limitRes) return limitRes;

  const store = getStore();
  try {
    const body = await req.json();
    const parsed = redeemConfirmSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Enter the OTP from the customer.' },
        { status: 400 }
      );
    }

    const { customerId, rewardId, otp } = parsed.data;
    const customer = await store.getCustomerById(customerId);
    if (!customer) throw new DomainError('CUSTOMER_NOT_FOUND', 'Customer not found.', 404);

    const codeHash = hashOtp(otp, `redeem:${auth.user.shopId}:${customer.mobileNumber}`);
    await store.verifyAndConsumeOtp({
      purpose: 'redeem_approval',
      mobileNumber: customer.mobileNumber,
      codeHash,
      shopId: auth.user.shopId,
      rewardId,
    });

    const result = await store.redeemPoints({
      shopId: auth.user.shopId,
      customerId,
      staffId: auth.user.id,
      staffName: auth.user.name,
      rewardId,
    });

    await store.recordLog({
      shopId: auth.user.shopId,
      actorName: auth.user.name,
      actorRole: auth.user.role,
      action: 'redeem_points',
      success: true,
      details: `Redeemed "${result.reward.title}" (-${result.reward.pointsCost} pts) for ${customer.qrCodeId}`,
    });

    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof DomainError) {
      await store.recordLog({
        shopId: auth.user.shopId,
        actorName: auth.user.name,
        actorRole: auth.user.role,
        action: 'redeem_points',
        success: false,
        details: err.message,
      });
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    console.error('cashier/redeem/confirm error:', err);
    return NextResponse.json({ error: 'Redemption failed.' }, { status: 500 });
  }
}
