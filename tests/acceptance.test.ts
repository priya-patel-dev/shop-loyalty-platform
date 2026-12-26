import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SqliteLoyaltyStore } from '@/lib/db/sqlite-store';
import { DomainError } from '@/lib/db';
import { generateQrCodeId, hashOtp, hashPassword } from '@/lib/auth/password';
import { escapeCsvCell } from '@/lib/csv';
import { getRecentWeekOptions } from '@/lib/date-weeks';
import { matchFoodAesthetic, parseQuickMenuInput } from '@/lib/menu-catalog';

describe('Shop Loyalty Points Platform — PDF Acceptance Tests', () => {
  let store: SqliteLoyaltyStore;

  beforeEach(() => {
    store = new SqliteLoyaltyStore(':memory:');
  });

  afterEach(() => {
    store.close();
  });

  it('1. Points earned at one shop do not appear at another shop', async () => {
    const customer = await store.createCustomer({
      name: 'Meera Iyer',
      mobileNumber: '9876543210',
      qrCodeId: generateQrCodeId(),
    });

    // QR code must be a random ID, never the mobile number
    expect(customer.qrCodeId).toMatch(/^LP-[A-Z0-9]{8}$/);
    expect(customer.qrCodeId).not.toContain(customer.mobileNumber);

    // Earn at Chai Corner (₹10 per point -> ₹500 = 50 pts)
    await store.earnPoints({
      shopId: 'shop-chai',
      customerId: customer.id,
      staffId: 'cashier-chai',
      staffName: 'Chai Corner Cashier',
      billNumber: 'INV-5001',
      amountRupees: 500,
    });

    expect(await store.getWalletBalance(customer.id, 'shop-chai')).toBe(50);
    expect(await store.getWalletBalance(customer.id, 'shop-fresh')).toBe(0);
    expect(await store.getWalletBalance(customer.id, 'shop-style')).toBe(0);
    expect(await store.getWalletBalance(customer.id, 'shop-book')).toBe(0);
    expect(await store.getWalletBalance(customer.id, 'shop-sweet')).toBe(0);
  });

  it('2. The same bill cannot be added twice at the same shop, and idempotency keys prevent double-tap credits', async () => {
    const customer = await store.createCustomer({
      name: 'Kiran Rao',
      mobileNumber: '9876543211',
      qrCodeId: generateQrCodeId(),
    });

    // First credit succeeds
    const first = await store.earnPoints({
      shopId: 'shop-chai',
      customerId: customer.id,
      staffId: 'cashier-chai',
      staffName: 'Chai Corner Cashier',
      billNumber: 'BILL-777',
      amountRupees: 300,
      idempotencyKey: 'idem-tap-001',
    });
    expect(first.walletBalance).toBe(30);
    expect(first.idempotentReplay).toBe(false);

    // Repeated tap with same idempotency key returns replay without double-crediting
    const replay = await store.earnPoints({
      shopId: 'shop-chai',
      customerId: customer.id,
      staffId: 'cashier-chai',
      staffName: 'Chai Corner Cashier',
      billNumber: 'BILL-777',
      amountRupees: 300,
      idempotencyKey: 'idem-tap-001',
    });
    expect(replay.idempotentReplay).toBe(true);
    expect(await store.getWalletBalance(customer.id, 'shop-chai')).toBe(30);

    // Same bill number (case-insensitive) with a new submission at the SAME shop is rejected
    await expect(
      store.earnPoints({
        shopId: 'shop-chai',
        customerId: customer.id,
        staffId: 'cashier-chai',
        staffName: 'Chai Corner Cashier',
        billNumber: 'bill-777',
        amountRupees: 300,
      })
    ).rejects.toMatchObject({ code: 'DUPLICATE_BILL' });

    // Same bill number at a DIFFERENT shop IS allowed
    const otherShop = await store.earnPoints({
      shopId: 'shop-book',
      customerId: customer.id,
      staffId: 'cashier-book',
      staffName: 'Book Nook Cashier',
      billNumber: 'BILL-777',
      amountRupees: 200,
    });
    expect(otherShop.walletBalance).toBe(20);
  });

  it('3. A customer cannot redeem more than the balance, and redemption requires a valid single-use OTP', async () => {
    const customer = await store.createCustomer({
      name: 'Neha Verma',
      mobileNumber: '9876543212',
      qrCodeId: generateQrCodeId(),
    });
    const chaiRewards = await store.listRewards('shop-chai');
    const masalaChai = chaiRewards.find((r) => r.pointsCost === 50)!;

    // Earn only 30 points (need 50)
    await store.earnPoints({
      shopId: 'shop-chai',
      customerId: customer.id,
      staffId: 'cashier-chai',
      staffName: 'Chai Corner Cashier',
      billNumber: 'CC-300',
      amountRupees: 300,
    });

    await expect(
      store.redeemPoints({
        shopId: 'shop-chai',
        customerId: customer.id,
        staffId: 'cashier-chai',
        staffName: 'Chai Corner Cashier',
        rewardId: masalaChai.id,
      })
    ).rejects.toMatchObject({ code: 'INSUFFICIENT_POINTS' });

    // Add 20 more points -> total 50
    await store.earnPoints({
      shopId: 'shop-chai',
      customerId: customer.id,
      staffId: 'cashier-chai',
      staffName: 'Chai Corner Cashier',
      billNumber: 'CC-301',
      amountRupees: 200,
    });

    // Issue OTP
    const salt = `redeem:shop-chai:${customer.mobileNumber}`;
    await store.createOtp({
      purpose: 'redeem_approval',
      mobileNumber: customer.mobileNumber,
      customerId: customer.id,
      shopId: 'shop-chai',
      rewardId: masalaChai.id,
      codeHash: hashOtp('4821', salt),
      devPlainCode: '4821',
    });

    // Wrong OTP rejected
    await expect(
      store.verifyAndConsumeOtp({
        purpose: 'redeem_approval',
        mobileNumber: customer.mobileNumber,
        shopId: 'shop-chai',
        rewardId: masalaChai.id,
        codeHash: hashOtp('0000', salt),
      })
    ).rejects.toMatchObject({ code: 'OTP_INVALID' });

    // Correct OTP succeeds once
    await store.verifyAndConsumeOtp({
      purpose: 'redeem_approval',
      mobileNumber: customer.mobileNumber,
      shopId: 'shop-chai',
      rewardId: masalaChai.id,
      codeHash: hashOtp('4821', salt),
    });

    // Reusing the same OTP fails
    await expect(
      store.verifyAndConsumeOtp({
        purpose: 'redeem_approval',
        mobileNumber: customer.mobileNumber,
        shopId: 'shop-chai',
        rewardId: masalaChai.id,
        codeHash: hashOtp('4821', salt),
      })
    ).rejects.toMatchObject({ code: 'OTP_NOT_FOUND' });

    // Redeem succeeds and deducts balance to 0
    const redeemed = await store.redeemPoints({
      shopId: 'shop-chai',
      customerId: customer.id,
      staffId: 'cashier-chai',
      staffName: 'Chai Corner Cashier',
      rewardId: masalaChai.id,
    });
    expect(redeemed.walletBalance).toBe(0);
    expect(redeemed.transaction.points).toBe(-50);
  });

  it('4. A cashier or shop owner cannot see or change another shop’s data', async () => {
    // Seeded transaction at Chai Corner
    const chaiTxs = await store.listTransactions({ shopId: 'shop-chai' });
    expect(chaiTxs.length).toBeGreaterThan(0);

    // Fresh Mart owner cannot cancel a Chai Corner bill
    await expect(
      store.cancelBill({
        transactionId: chaiTxs[0].id,
        expectedShopId: 'shop-fresh',
        staffId: 'owner-fresh',
        staffName: 'Fresh Mart Owner',
      })
    ).rejects.toMatchObject({ code: 'FORBIDDEN_SHOP' });

    // Fresh Mart owner cannot modify a Chai Corner reward
    const chaiRewards = await store.listRewards('shop-chai');
    await expect(
      store.updateReward(chaiRewards[0].id, 'shop-fresh', { pointsCost: 1 })
    ).rejects.toMatchObject({ code: 'FORBIDDEN_SHOP' });

    // Fresh Mart owner cannot deactivate a Chai Corner cashier
    await expect(
      store.updateStaff('cashier-chai', 'shop-fresh', { active: false })
    ).rejects.toMatchObject({ code: 'FORBIDDEN_SHOP' });
  });

  it('5. Cancelled bills remove their points via append-only ledger and block cancellation if already spent', async () => {
    const customer = await store.createCustomer({
      name: 'Arjun Mehta',
      mobileNumber: '9876543213',
      qrCodeId: generateQrCodeId(),
    });

    const earned = await store.earnPoints({
      shopId: 'shop-chai',
      customerId: customer.id,
      staffId: 'cashier-chai',
      staffName: 'Chai Corner Cashier',
      billNumber: 'CC-CANCEL-1',
      amountRupees: 600, // 60 pts
    });
    expect(earned.walletBalance).toBe(60);

    // Cancel bill -> balance goes to 0, both original earn & cancel reversal exist in ledger
    const cancelled = await store.cancelBill({
      transactionId: earned.transaction.id,
      expectedShopId: 'shop-chai',
      staffId: 'owner-chai',
      staffName: 'Chai Corner Owner',
      reason: 'Customer returned order',
    });
    expect(cancelled.walletBalance).toBe(0);
    expect(cancelled.transaction.type).toBe('cancel');
    expect(cancelled.transaction.points).toBe(-60);

    const history = await store.listTransactions({ customerId: customer.id });
    expect(history).toHaveLength(2);
    expect(history.some((t) => t.type === 'earn' && t.cancelled)).toBe(true);
    expect(history.some((t) => t.type === 'cancel' && t.points === -60)).toBe(true);

    // Now earn 50 pts, redeem them, and verify bill cancellation is blocked
    const earned2 = await store.earnPoints({
      shopId: 'shop-chai',
      customerId: customer.id,
      staffId: 'cashier-chai',
      staffName: 'Chai Corner Cashier',
      billNumber: 'CC-SPENT-1',
      amountRupees: 500,
    });
    const reward = (await store.listRewards('shop-chai')).find((r) => r.pointsCost === 50)!;
    await store.redeemPoints({
      shopId: 'shop-chai',
      customerId: customer.id,
      staffId: 'cashier-chai',
      staffName: 'Chai Corner Cashier',
      rewardId: reward.id,
    });

    await expect(
      store.cancelBill({
        transactionId: earned2.transaction.id,
        expectedShopId: 'shop-chai',
        staffId: 'owner-chai',
        staffName: 'Chai Corner Owner',
      })
    ).rejects.toMatchObject({ code: 'POINTS_ALREADY_REDEEMED' });
  });

  it('6. Five shops can add points at the same time cleanly with separate balances', async () => {
    const customer = await store.createCustomer({
      name: 'Sonal Joshi',
      mobileNumber: '9876543214',
      qrCodeId: generateQrCodeId(),
    });

    const shopPlans = [
      { shopId: 'shop-chai', staffId: 'cashier-chai', bill: 'SIM-1', amount: 500, expectedPts: 50 },
      { shopId: 'shop-fresh', staffId: 'cashier-fresh', bill: 'SIM-2', amount: 400, expectedPts: 20 },
      { shopId: 'shop-style', staffId: 'cashier-style', bill: 'SIM-3', amount: 1000, expectedPts: 100 },
      { shopId: 'shop-book', staffId: 'cashier-book', bill: 'SIM-4', amount: 300, expectedPts: 30 },
      { shopId: 'shop-sweet', staffId: 'cashier-sweet', bill: 'SIM-5', amount: 300, expectedPts: 20 },
    ];

    // Execute all 5 shops concurrently
    const results = await Promise.all(
      shopPlans.map((p) =>
        store.earnPoints({
          shopId: p.shopId,
          customerId: customer.id,
          staffId: p.staffId,
          staffName: `${p.shopId} cashier`,
          billNumber: p.bill,
          amountRupees: p.amount,
        })
      )
    );

    expect(results).toHaveLength(5);
    for (const plan of shopPlans) {
      expect(await store.getWalletBalance(customer.id, plan.shopId)).toBe(plan.expectedPts);
    }
  });

  it('7. Supports phone-less lookup by mobile number, points expiry sweeps, and safe CSV escaping', async () => {
    const customer = await store.createCustomer({
      name: 'Ramesh Nair',
      mobileNumber: '9876543215',
      qrCodeId: generateQrCodeId(),
    });

    // Lookup by mobile number (customer without phone)
    const foundByMobile = await store.findCustomerByQrOrMobile('9876543215');
    expect(foundByMobile?.id).toBe(customer.id);

    // Earn points with 180-day expiry, then run expiry sweep 200 days in the future
    await store.earnPoints({
      shopId: 'shop-chai',
      customerId: customer.id,
      staffId: 'cashier-chai',
      staffName: 'Chai Corner Cashier',
      billNumber: 'EXP-1',
      amountRupees: 400, // 40 pts
    });
    expect(await store.getWalletBalance(customer.id, 'shop-chai')).toBe(40);

    const futureIso = new Date(Date.now() + 200 * 86400 * 1000).toISOString();
    const expired = await store.expirePoints(futureIso);
    expect(expired.totalPointsExpired).toBeGreaterThanOrEqual(40);
    expect(await store.getWalletBalance(customer.id, 'shop-chai')).toBe(0);

    // CSV formula injection protection
    expect(escapeCsvCell('=CMD|calc')).toBe(`"'=CMD|calc"`);
    expect(escapeCsvCell('normal text')).toBe(`"normal text"`);
    expect(DomainError).toBeDefined();
  });

  it('8. Tracks cafe reward expenses, manual expenses, sales analytics, and cross-cafe expense isolation', async () => {
    const beforeMetrics = await store.getMetrics('shop-chai');

    // Add a manual cafe expense at Chai Corner
    const exp = await store.createExpense({
      shopId: 'shop-chai',
      category: 'supplies',
      title: 'Organic Ginger & Cardamom',
      amountRupees: 850,
      recordedById: 'owner-chai',
      recordedByName: 'Chai Corner Owner',
    });
    expect(exp.amountRupees).toBe(850);

    // Fresh Mart owner CANNOT delete Chai Corner's expense
    await expect(store.deleteExpense(exp.id, 'shop-fresh')).rejects.toMatchObject({
      code: 'FORBIDDEN_SHOP',
    });

    // Redeem a Free Masala Chai (50 pts, ₹25 cafe cost) for Asha at Chai Corner
    const chaiRewards = await store.listRewards('shop-chai');
    const freeChai = chaiRewards.find((r) => r.title === 'Free Masala Chai')!;
    expect(freeChai.costRupees).toBe(25);

    const redeemed = await store.redeemPoints({
      shopId: 'shop-chai',
      customerId: 'cust-asha',
      staffId: 'cashier-chai',
      staffName: 'Chai Corner Cashier',
      rewardId: freeChai.id,
    });
    expect(redeemed.transaction.expenseRupees).toBe(25);

    const afterMetrics = await store.getMetrics('shop-chai');
    expect(afterMetrics.manualExpenseRupees).toBe(beforeMetrics.manualExpenseRupees + 850);
    expect(afterMetrics.rewardExpenseRupees).toBe(beforeMetrics.rewardExpenseRupees + 25);
    expect(afterMetrics.totalExpenseRupees).toBe(beforeMetrics.totalExpenseRupees + 875);

    // Shop customers & cashier performance summaries reflect cafe data
    const shopCustomers = await store.listShopCustomers('shop-chai');
    expect(shopCustomers.length).toBeGreaterThanOrEqual(2);
    const staffPerf = await store.listCashierPerformance('shop-chai');
    expect(staffPerf.some((p) => p.staffId === 'cashier-chai' && p.rewardExpenseRupees >= 25)).toBe(
      true
    );

    // Chai Corner owner CAN delete their own expense
    await store.deleteExpense(exp.id, 'shop-chai');
    const finalMetrics = await store.getMetrics('shop-chai');
    expect(finalMetrics.manualExpenseRupees).toBe(beforeMetrics.manualExpenseRupees);
  });

  it('9. Filters transactions and metrics by week and removes data older than 1 month (30 days) while preserving wallet balances', async () => {
    const weeks = getRecentWeekOptions(new Date(), 30);
    expect(weeks.length).toBeGreaterThanOrEqual(4);
    const thisWeek = weeks[0];
    const lastWeek = weeks[1];

    // Current week transactions should appear in thisWeek, not lastWeek
    const thisWeekTxs = await store.listTransactions({
      shopId: 'shop-chai',
      fromIso: thisWeek.fromIso,
      toIso: thisWeek.toIso,
    });
    expect(thisWeekTxs.length).toBeGreaterThan(0);

    const lastWeekTxs = await store.listTransactions({
      shopId: 'shop-chai',
      fromIso: lastWeek.fromIso,
      toIso: lastWeek.toIso,
    });
    expect(lastWeekTxs.length).toBe(0);

    // Check wallet balance before 30-day purge
    const ashaBalBefore = await store.getWalletBalance('cust-asha', 'shop-chai');
    expect(ashaBalBefore).toBe(50);

    // Running purge right now removes nothing (all seeded data is fresh)
    const nowPurge = await store.purgeOldData(30);
    expect(nowPurge.transactionsRemoved).toBe(0);

    // Running purge as of 35 days in the future removes old transactions, expenses, and logs
    // while keeping customer wallet points balance intact!
    const plus35DaysIso = new Date(Date.now() + 35 * 86400 * 1000).toISOString();
    const futurePurge = await store.purgeOldData(30, plus35DaysIso);
    expect(futurePurge.transactionsRemoved).toBeGreaterThan(0);
    expect(futurePurge.expensesRemoved).toBeGreaterThan(0);
    expect(futurePurge.logsRemoved).toBeGreaterThan(0);

    const remainingTxs = await store.listTransactions({ shopId: 'shop-chai' });
    expect(remainingTxs.length).toBe(0);

    // Wallet balance is preserved!
    expect(await store.getWalletBalance('cust-asha', 'shop-chai')).toBe(ashaBalBefore);
  });

  it('10. Converts cafe item names into 3D digital menu items with real food photos and enforces shop isolation', async () => {
    const drafts = parseQuickMenuInput(
      'Masala Chai ₹50, Chicken Burger - 240, Cold Coffee, Chocolate Brownie (195)'
    );
    expect(drafts).toHaveLength(4);
    expect(drafts[0].name).toBe('Masala Chai');
    expect(drafts[0].priceRupees).toBe(50);
    expect(drafts[0].imageUrl).toContain('https://images.unsplash.com/');
    expect(drafts[1].dietary).toBe('non_veg');
    expect(drafts[1].priceRupees).toBe(240);
    expect(drafts[2].category).toBe('Cold Brews & Shakes');
    expect(drafts[3].priceRupees).toBe(195);

    const customPreset = matchFoodAesthetic('Truffle Hazelnut Elixir');
    expect(customPreset.imageUrl).toContain('https://images.unsplash.com/');
    expect(customPreset.description.length).toBeGreaterThan(10);

    // Replace Sweet House menu with these 4 items
    const saved = await store.bulkCreateMenuItems('shop-sweet', drafts, true);
    expect(saved).toHaveLength(4);

    // Chai Corner owner CANNOT edit or delete Sweet House menu items
    await expect(
      store.updateMenuItem(saved[0].id, 'shop-chai', { priceRupees: 1 })
    ).rejects.toMatchObject({ code: 'FORBIDDEN_SHOP' });

    await expect(
      store.deleteMenuItem(saved[0].id, 'shop-chai')
    ).rejects.toMatchObject({ code: 'FORBIDDEN_SHOP' });

    // Sweet House owner can update price and mark sold out
    const updated = await store.updateMenuItem(saved[0].id, 'shop-sweet', {
      priceRupees: 60,
      available: false,
    });
    expect(updated.priceRupees).toBe(60);
    expect(updated.available).toBe(false);

    // Public list (onlyAvailable=true) excludes sold-out item
    const publicItems = await store.listMenuItems('shop-sweet', true);
    expect(publicItems).toHaveLength(3);

    // Delete works for owning shop
    await store.deleteMenuItem(saved[0].id, 'shop-sweet');
    const afterDelete = await store.listMenuItems('shop-sweet', false);
    expect(afterDelete).toHaveLength(3);
  });

  it('11. Handles guest digital menu ordering, status updates, and cross-cafe order isolation', async () => {
    const chaiMenu = await store.listMenuItems('shop-chai', true);
    expect(chaiMenu.length).toBeGreaterThanOrEqual(2);

    const first = chaiMenu[0];
    const order = await store.createMenuOrder({
      shopId: 'shop-chai',
      orderCode: 'ORD-T101',
      customerName: 'Asha',
      tableNumber: '5',
      mobileNumber: '9000000001',
      note: 'Less sugar',
      items: [
        {
          menuItemId: first.id,
          name: first.name,
          priceRupees: first.priceRupees,
          quantity: 2,
          imageUrl: first.imageUrl,
        },
      ],
      totalRupees: first.priceRupees * 2,
    });

    expect(order.status).toBe('pending');
    expect(order.totalRupees).toBe(first.priceRupees * 2);

    // Fresh Mart cannot modify Chai Corner's order
    await expect(
      store.updateMenuOrderStatus(order.id, 'shop-fresh', 'served')
    ).rejects.toMatchObject({ code: 'FORBIDDEN_SHOP' });

    // Chai Corner can advance order status
    const preparing = await store.updateMenuOrderStatus(order.id, 'shop-chai', 'preparing');
    expect(preparing.status).toBe('preparing');

    const ready = await store.updateMenuOrderStatus(order.id, 'shop-chai', 'ready');
    expect(ready.status).toBe('ready');

    const listed = await store.listMenuOrders('shop-chai');
    expect(listed.some((o) => o.id === order.id && o.status === 'ready')).toBe(true);
  });

  it('12. New cafe owner self-onboarding creates isolated shop, reward, and owner login', async () => {
    const result = await store.createShop({
      name: 'Velvet Roast Cafe',
      rupeesPerPoint: 15,
      pointsExpiryDays: 90,
      defaultRewardTitle: 'Free Cappuccino',
      defaultRewardPointsCost: 40,
      defaultRewardCostRupees: 35,
      owner: {
        name: 'Meera Kapoor',
        email: 'meera@velvetroast.in',
        passwordHash: hashPassword('secret123'),
      },
    });

    expect(result.shop.name).toBe('Velvet Roast Cafe');
    expect(result.shop.rupeesPerPoint).toBe(15);
    expect(result.reward.title).toBe('Free Cappuccino');
    expect(result.owner?.role).toBe('shop_owner');
    expect(result.owner?.shopId).toBe(result.shop.id);

    const lookedUp = await store.getStaffByEmail('meera@velvetroast.in');
    expect(lookedUp).not.toBeNull();
    expect(lookedUp?.shopId).toBe(result.shop.id);
    expect(lookedUp?.role).toBe('shop_owner');

    // Duplicate email is rejected cleanly
    await expect(
      store.createShop({
        name: 'Duplicate Email Cafe',
        rupeesPerPoint: 10,
        pointsExpiryDays: 180,
        defaultRewardTitle: 'Free Tea',
        defaultRewardPointsCost: 30,
        owner: {
          name: 'Other Person',
          email: 'meera@velvetroast.in',
          passwordHash: hashPassword('secret456'),
        },
      })
    ).rejects.toMatchObject({ code: 'DUPLICATE_EMAIL' });
  });
});
