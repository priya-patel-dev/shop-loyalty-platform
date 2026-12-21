import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth/session';
import { getStore } from '@/lib/db';

export async function GET(req: NextRequest) {
  const auth = await requireRole(['cashier']);
  if ('error' in auth) return auth.error;
  if (!auth.user.shopId) {
    return NextResponse.json({ error: 'Account is not assigned to a shop.' }, { status: 403 });
  }

  const q = req.nextUrl.searchParams.get('q')?.trim() || '';
  const requestedShopId = req.nextUrl.searchParams.get('shopId');
  const store = getStore();

  // Security check: Cashiers/owners can never query another shop's wallet
  if (requestedShopId && requestedShopId !== auth.user.shopId) {
    await store.recordLog({
      shopId: auth.user.shopId,
      actorName: auth.user.name,
      actorRole: auth.user.role,
      action: 'cross_shop_access',
      success: false,
      details: `Blocked attempt to access another shop (${requestedShopId})`,
    });
    return NextResponse.json(
      { error: 'Access denied: you can only view data for your own shop.' },
      { status: 403 }
    );
  }

  if (!q) {
    return NextResponse.json({ error: 'Enter a QR code ID or 10-digit mobile number.' }, { status: 400 });
  }

  await store.expirePoints();
  const customer = await store.findCustomerByQrOrMobile(q);
  if (!customer) {
    await store.recordLog({
      shopId: auth.user.shopId,
      actorName: auth.user.name,
      actorRole: auth.user.role,
      action: 'lookup_customer',
      success: false,
      details: `No customer found for lookup "${q}"`,
    });
    return NextResponse.json(
      { error: 'No customer found for that QR code or mobile number.' },
      { status: 404 }
    );
  }

  const [shop, pointsBalance, rewards] = await Promise.all([
    store.getShopById(auth.user.shopId),
    store.getWalletBalance(customer.id, auth.user.shopId),
    store.listRewards(auth.user.shopId, false),
  ]);

  return NextResponse.json({
    customer: {
      id: customer.id,
      name: customer.name,
      qrCodeId: customer.qrCodeId,
      // Mask mobile number in cashier UI for customer privacy
      maskedMobile: `******${customer.mobileNumber.slice(-4)}`,
    },
    shop,
    pointsBalance,
    rewards,
  });
}
