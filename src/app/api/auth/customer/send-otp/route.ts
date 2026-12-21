import { NextRequest, NextResponse } from 'next/server';
import { generateNumericOtp, hashOtp } from '@/lib/auth/password';
import { getStore } from '@/lib/db';
import { isDevOtpMode, sendSmsOtp } from '@/lib/otp/msg91';
import { customerSendOtpSchema } from '@/lib/validation';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = customerSendOtpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Enter a valid 10-digit mobile number.' },
        { status: 400 }
      );
    }

    const { mobileNumber } = parsed.data;
    const store = getStore();
    const existing = await store.getCustomerByMobile(mobileNumber);

    const otp = generateNumericOtp(4);
    const codeHash = hashOtp(otp, `customer_auth:${mobileNumber}`);
    const devMode = isDevOtpMode();

    await store.createOtp({
      purpose: 'customer_auth',
      mobileNumber,
      customerId: existing?.id ?? null,
      codeHash,
      devPlainCode: devMode ? otp : null,
      ttlSeconds: 300,
    });

    const delivery = await sendSmsOtp({
      mobileNumber,
      otp,
      contextLabel: existing ? 'Customer Login' : 'Customer Sign-Up',
    });

    await store.recordLog({
      shopId: null,
      actorName: existing ? existing.name : mobileNumber,
      actorRole: 'customer',
      action: 'customer_send_otp',
      success: true,
      details: `Sent auth OTP to mobile ending in ${mobileNumber.slice(-4)} via ${delivery.deliveredVia}`,
    });

    return NextResponse.json({
      ok: true,
      isNewCustomer: !existing,
      deliveredVia: delivery.deliveredVia,
      devOtp: delivery.devOtp,
    });
  } catch (err) {
    console.error('customer/send-otp error:', err);
    return NextResponse.json({ error: 'Could not send OTP. Please try again.' }, { status: 500 });
  }
}
