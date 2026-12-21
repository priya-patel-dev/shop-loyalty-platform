/**
 * MSG91 SMS OTP Delivery Adapter
 *
 * - Production: Calls MSG91 Flow / OTP API v5 when MSG91_AUTH_KEY and MSG91_TEMPLATE_ID are configured.
 * - Local / Demo: Logs OTP safely and exposes devOtp so end-to-end testing works without SMS credits.
 */

export interface SendSmsOtpResult {
  deliveredVia: 'msg91' | 'dev_console';
  devOtp?: string;
}

export function isDevOtpMode(): boolean {
  if (process.env.MSG91_AUTH_KEY && process.env.MSG91_TEMPLATE_ID) {
    return process.env.NEXT_PUBLIC_DEV_OTP_MODE === 'true';
  }
  return true;
}

export async function sendSmsOtp(params: {
  mobileNumber: string;
  otp: string;
  contextLabel: string;
}): Promise<SendSmsOtpResult> {
  const authKey = process.env.MSG91_AUTH_KEY;
  const templateId = process.env.MSG91_TEMPLATE_ID;
  const senderId = process.env.MSG91_SENDER_ID || 'LOYALP';

  if (authKey && templateId) {
    const mobileWithCountry = `91${params.mobileNumber}`;
    const response = await fetch('https://control.msg91.com/api/v5/otp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        authkey: authKey,
      },
      body: JSON.stringify({
        template_id: templateId,
        mobile: mobileWithCountry,
        otp: params.otp,
        sender: senderId,
      }),
    });

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      throw new Error(`MSG91 OTP delivery failed (${response.status}): ${body}`);
    }

    return {
      deliveredVia: 'msg91',
      devOtp: process.env.NEXT_PUBLIC_DEV_OTP_MODE === 'true' ? params.otp : undefined,
    };
  }

  // Local / Sandbox fallback
  console.info(
    `[DEV OTP] (${params.contextLabel}) Mobile +91-${params.mobileNumber} => OTP: ${params.otp}`
  );
  return {
    deliveredVia: 'dev_console',
    devOtp: params.otp,
  };
}
