import type {
  ActivityLog,
  CafeExpense,
  CancelBillResult,
  CashierPerformanceSummary,
  Customer,
  DateRangeFilter,
  EarnPointsResult,
  ExpenseCategory,
  ExpirePointsResult,
  MenuDietary,
  MenuItem,
  MenuOrder,
  MenuOrderItem,
  MenuOrderStatus,
  OtpPurpose,
  OtpRecord,
  PurgeOldDataResult,
  RedeemPointsResult,
  Reward,
  Shop,
  ShopCustomerSummary,
  ShopMetrics,
  ShopWalletSummary,
  StaffMember,
  StaffRole,
  StaffWithHash,
  Transaction,
} from '@/lib/types';

export class DomainError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status = 400) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
    this.status = status;
  }
}

export interface LoyaltyStore {
  readonly driver: 'sqlite' | 'supabase';

  // Shops & Rewards
  listShops(includeInactive?: boolean): Promise<Shop[]>;
  getShopById(shopId: string): Promise<Shop | null>;
  createShop(input: {
    name: string;
    rupeesPerPoint: number;
    pointsExpiryDays: number | null;
    defaultRewardTitle: string;
    defaultRewardPointsCost: number;
    defaultRewardCostRupees?: number;
    owner?: { name: string; email: string; passwordHash: string };
  }): Promise<{ shop: Shop; reward: Reward; owner?: StaffMember }>;
  updateShop(
    shopId: string,
    patch: {
      name?: string;
      rupeesPerPoint?: number;
      pointsExpiryDays?: number | null;
      active?: boolean;
    }
  ): Promise<Shop>;

  listRewards(shopId: string, includeInactive?: boolean): Promise<Reward[]>;
  getRewardById(rewardId: string): Promise<Reward | null>;
  createReward(input: {
    shopId: string;
    title: string;
    description: string;
    pointsCost: number;
    costRupees?: number;
  }): Promise<Reward>;
  updateReward(
    rewardId: string,
    expectedShopId: string | null,
    patch: {
      title?: string;
      description?: string;
      pointsCost?: number;
      costRupees?: number;
      active?: boolean;
    }
  ): Promise<Reward>;

  // Cafe Expenses
  listExpenses(shopId?: string, limit?: number, dateRange?: DateRangeFilter): Promise<CafeExpense[]>;
  createExpense(input: {
    shopId: string;
    category: ExpenseCategory;
    title: string;
    amountRupees: number;
    expenseDate?: string;
    note?: string | null;
    recordedById: string;
    recordedByName: string;
  }): Promise<CafeExpense>;
  deleteExpense(expenseId: string, expectedShopId: string | null): Promise<void>;

  // Digital Cafe Menu
  listMenuItems(shopId: string, onlyAvailable?: boolean): Promise<MenuItem[]>;
  createMenuItem(input: {
    shopId: string;
    name: string;
    category: string;
    description: string;
    priceRupees: number;
    imageUrl: string;
    dietary: MenuDietary;
    badge?: string | null;
  }): Promise<MenuItem>;
  bulkCreateMenuItems(
    shopId: string,
    items: Array<{
      name: string;
      category: string;
      description: string;
      priceRupees: number;
      imageUrl: string;
      dietary: MenuDietary;
      badge?: string | null;
    }>,
    replaceExisting?: boolean
  ): Promise<MenuItem[]>;
  updateMenuItem(
    itemId: string,
    expectedShopId: string | null,
    patch: {
      name?: string;
      category?: string;
      description?: string;
      priceRupees?: number;
      imageUrl?: string;
      dietary?: MenuDietary;
      badge?: string | null;
      available?: boolean;
    }
  ): Promise<MenuItem>;
  deleteMenuItem(itemId: string, expectedShopId: string | null): Promise<void>;

  // Digital Menu Guest Orders
  createMenuOrder(input: {
    shopId: string;
    orderCode: string;
    customerName: string;
    tableNumber: string;
    mobileNumber?: string | null;
    note?: string | null;
    items: MenuOrderItem[];
    totalRupees: number;
  }): Promise<MenuOrder>;
  listMenuOrders(shopId: string, limit?: number): Promise<MenuOrder[]>;
  getMenuOrderById(orderId: string, shopId?: string): Promise<MenuOrder | null>;
  updateMenuOrderStatus(
    orderId: string,
    expectedShopId: string | null,
    status: MenuOrderStatus
  ): Promise<MenuOrder>;

  // Customers & Wallets
  listCustomers(): Promise<Customer[]>;
  getCustomerById(customerId: string): Promise<Customer | null>;
  getCustomerByMobile(mobileNumber: string): Promise<Customer | null>;
  findCustomerByQrOrMobile(query: string): Promise<Customer | null>;
  createCustomer(input: {
    name: string;
    mobileNumber: string;
    qrCodeId: string;
  }): Promise<Customer>;
  getWalletBalance(customerId: string, shopId: string): Promise<number>;
  getCustomerWalletSummaries(customerId: string): Promise<ShopWalletSummary[]>;
  listShopCustomers(shopId: string): Promise<ShopCustomerSummary[]>;

  // Staff
  getStaffByEmail(email: string): Promise<StaffWithHash | null>;
  getStaffById(staffId: string): Promise<StaffMember | null>;
  listStaff(shopId?: string): Promise<StaffMember[]>;
  createStaff(input: {
    shopId: string | null;
    name: string;
    email: string;
    passwordHash: string;
    role: StaffRole;
  }): Promise<StaffMember>;
  updateStaff(
    staffId: string,
    expectedShopId: string | null,
    patch: { name?: string; active?: boolean; passwordHash?: string }
  ): Promise<StaffMember>;
  listCashierPerformance(
    shopId: string,
    dateRange?: DateRangeFilter
  ): Promise<CashierPerformanceSummary[]>;

  // OTP Management
  createOtp(input: {
    purpose: OtpPurpose;
    mobileNumber: string;
    customerId?: string | null;
    shopId?: string | null;
    rewardId?: string | null;
    codeHash: string;
    devPlainCode?: string | null;
    ttlSeconds?: number;
  }): Promise<OtpRecord>;
  verifyAndConsumeOtp(input: {
    purpose: OtpPurpose;
    mobileNumber: string;
    codeHash: string;
    shopId?: string | null;
    rewardId?: string | null;
  }): Promise<OtpRecord>;
  listActiveCustomerOtps(customerId: string): Promise<
    Array<{
      id: string;
      shopId: string;
      shopName: string;
      rewardTitle: string;
      devPlainCode: string;
      expiresAt: string;
    }>
  >;

  // Core Ledger Operations
  earnPoints(input: {
    shopId: string;
    customerId: string;
    staffId: string;
    staffName: string;
    billNumber: string;
    amountRupees: number;
    note?: string | null;
    idempotencyKey?: string | null;
  }): Promise<EarnPointsResult>;

  redeemPoints(input: {
    shopId: string;
    customerId: string;
    staffId: string;
    staffName: string;
    rewardId: string;
  }): Promise<RedeemPointsResult>;

  cancelBill(input: {
    transactionId: string;
    expectedShopId: string | null;
    staffId: string;
    staffName: string;
    reason?: string | null;
  }): Promise<CancelBillResult>;

  expirePoints(asOfIso?: string): Promise<ExpirePointsResult>;
  purgeOldData(retentionDays?: number, asOfIso?: string): Promise<PurgeOldDataResult>;
  maybeAutoPurge(retentionDays?: number): Promise<void>;

  // Queries & Audit Logs
  listTransactions(filters?: {
    shopId?: string;
    customerId?: string;
    search?: string;
    fromIso?: string;
    toIso?: string;
    limit?: number;
  }): Promise<Transaction[]>;

  recordLog(input: {
    shopId?: string | null;
    actorName: string;
    actorRole: string;
    action: string;
    success: boolean;
    details: string;
  }): Promise<ActivityLog>;

  listLogs(filters?: {
    shopId?: string;
    search?: string;
    fromIso?: string;
    toIso?: string;
    limit?: number;
  }): Promise<ActivityLog[]>;

  getMetrics(shopId?: string, dateRange?: DateRangeFilter): Promise<ShopMetrics>;
}

let cachedStore: LoyaltyStore | null = null;

export function getStore(): LoyaltyStore {
  if (cachedStore) return cachedStore;

  const driverPref = (process.env.DB_DRIVER || 'auto').toLowerCase();
  const hasSupabase = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
  );

  if (driverPref === 'supabase' || (driverPref === 'auto' && hasSupabase)) {
    const { SupabaseLoyaltyStore } = require('./supabase-store') as typeof import('./supabase-store');
    cachedStore = new SupabaseLoyaltyStore();
    return cachedStore;
  }

  const { SqliteLoyaltyStore } = require('./sqlite-store') as typeof import('./sqlite-store');
  cachedStore = new SqliteLoyaltyStore(process.env.SQLITE_DB_PATH);
  return cachedStore;
}

export function resetStoreForTests(store?: LoyaltyStore | null): void {
  cachedStore = store ?? null;
}
