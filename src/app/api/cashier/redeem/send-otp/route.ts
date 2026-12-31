import { NextRequest, NextResponse } from 'next/server';
import { generateNumericOtp, hashOtp } from '@/lib/auth/password';
import { requireRole } from '@/lib/auth/session';
import { DomainError, getStore } from '@/lib/db';
import { isDevOtpMode, sendSmsOtp } from '@/lib/otp/msg91';
import { verifySameOrigin } from '@/lib/security/csrf';
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit';
import { redeemSendOtpSchema } from '@/lib/validation';

export async function POST(req: NextRequest) {
  const csrfErr = verifySameOrigin(req);
  if (csrfErr) return csrfErr;

  const auth = await requireRole(['cashier']);
  if ('error' in auth) return auth.error;
  if (!auth.user.shopId) {
    return NextResponse.json({ error: 'Account is not assigned to a shop.' }, { status: 403 });
  }

  const limitRes = checkRateLimit({
    key: `redeem_send_otp:${auth.user.id}:${getClientIp(req)}`,
    limit: 15,
    windowMs: 5 * 60_000,
  });
  if (limitRes) return limitRes;

  const store = getStore();
  try {
    const body = await req.json();
    const parsed = redeemSendOtpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Select a customer and reward.' },
        { status: 400 }
      );
    }

    const { customerId, rewardId } = parsed.data;
    const [customer, reward, balance, shop] = await Promise.all([
      store.getCustomerById(customerId),
      store.getRewardById(rewardId),
      store.getWalletBalance(customerId, auth.user.shopId),
      store.getShopById(auth.user.shopId),
    ]);

    if (!customer) throw new DomainError('CUSTOMER_NOT_FOUND', 'Customer not found.', 404);
    if (!reward || reward.shopId !== auth.user.shopId || !reward.active) {
      throw new DomainError('REWARD_NOT_FOUND', 'Reward does not belong to this shop.', 404);
    }
    if (balance < reward.pointsCost) {
      throw new DomainError(
        'INSUFFICIENT_POINTS',
        `Customer has ${balance} pts at ${shop?.name || 'this shop'}, but "${reward.title}" requires ${reward.pointsCost} pts.`,
        400
      );
    }

    const otp = generateNumericOtp(4);
    const codeHash = hashOtp(otp, `redeem:${auth.user.shopId}:${customer.mobileNumber}`);
    const devMode = isDevOtpMode();

    await store.createOtp({
      purpose: 'redeem_approval',
      mobileNumber: customer.mobileNumber,
      customerId: customer.id,
      shopId: auth.user.shopId,
      rewardId: reward.id,
      codeHash,
      devPlainCode: devMode ? otp : null,
      ttlSeconds: 300,
    });

    const delivery = await sendSmsOtp({
      mobileNumber: customer.mobileNumber,
      otp,
      contextLabel: `Redeem "${reward.title}" at ${shop?.name || 'Shop'}`,
    });

    await store.recordLog({
      shopId: auth.user.shopId,
      actorName: auth.user.name,
      actorRole: auth.user.role,
      action: 'redeem_send_otp',
      success: true,
      details: `Sent redemption OTP to ${customer.qrCodeId} for "${reward.title}" (${reward.pointsCost} pts)`,
    });

    return NextResponse.json({
      ok: true,
      deliveredVia: delivery.deliveredVia,
      // In production (MSG91 configured & DEV_OTP_MODE != true), devOtp is undefined
      devOtp: delivery.devOtp,
      message: `OTP sent to customer's mobile ending in ${customer.mobileNumber.slice(-4)}.`,
    });
  } catch (err) {
    if (err instanceof DomainError) {
      await store.recordLog({
        shopId: auth.user.shopId,
        actorName: auth.user.name,
        actorRole: auth.user.role,
        action: 'redeem_send_otp',
        success: false,
        details: err.message,
      });
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    console.error('cashier/redeem/send-otp error:', err);
    return NextResponse.json({ error: 'Could not send redemption OTP.' }, { status: 500 });
  }
}
