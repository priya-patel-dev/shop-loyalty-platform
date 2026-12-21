export type StaffRole = 'cashier' | 'shop_owner' | 'platform_admin';
export type UserRole = 'customer' | StaffRole;
export type TransactionType = 'earn' | 'redeem' | 'cancel' | 'expire';
export type OtpPurpose = 'customer_auth' | 'redeem_approval';
export type ExpenseCategory =
  | 'rewards_promo'
  | 'supplies'
  | 'staff'
  | 'utilities'
  | 'rent'
  | 'other';

export type MenuDietary = 'veg' | 'non_veg' | 'egg';
export type MenuTheme = 'espresso_gold' | 'marble_copper' | 'terracotta_cream';

export interface MenuItem {
  id: string;
  shopId: string;
  name: string;
  category: string;
  description: string;
  priceRupees: number;
  imageUrl: string;
  dietary: MenuDietary;
  badge: string | null;
  available: boolean;
  sortOrder: number;
  createdAt: string;
}

export type MenuOrderStatus = 'pending' | 'preparing' | 'ready' | 'served' | 'cancelled';

export interface MenuOrderItem {
  menuItemId: string;
  name: string;
  priceRupees: number;
  quantity: number;
  imageUrl?: string;
}

export interface MenuOrder {
  id: string;
  orderCode: string;
  shopId: string;
  shopName?: string;
  customerName: string;
  tableNumber: string;
  mobileNumber: string | null;
  note: string | null;
  items: MenuOrderItem[];
  totalRupees: number;
  status: MenuOrderStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Shop {
  id: string;
  name: string;
  rupeesPerPoint: number;
  pointsExpiryDays: number | null;
  active: boolean;
  createdAt: string;
}

export interface Reward {
  id: string;
  shopId: string;
  title: string;
  description: string;
  pointsCost: number;
  costRupees: number;
  active: boolean;
  createdAt: string;
}

export interface CafeExpense {
  id: string;
  shopId: string;
  shopName?: string;
  category: ExpenseCategory;
  title: string;
  amountRupees: number;
  expenseDate: string;
  note: string | null;
  recordedById: string | null;
  recordedByName: string;
  createdAt: string;
}

export interface Customer {
  id: string;
  name: string;
  mobileNumber: string;
  qrCodeId: string;
  consentAcceptedAt: string;
  createdAt: string;
}

export interface ShopCustomerSummary {
  customerId: string;
  name: string;
  qrCodeId: string;
  maskedMobile: string;
  pointsBalance: number;
  visitsCount: number;
  totalSpendRupees: number;
  lastVisitAt: string | null;
}

export interface CashierPerformanceSummary {
  staffId: string;
  staffName: string;
  email: string;
  active: boolean;
  billsCount: number;
  salesRupees: number;
  pointsIssued: number;
  redemptionsCount: number;
  rewardExpenseRupees: number;
}

export interface ShopMetrics {
  shopsCount: number;
  customersCount: number;
  repeatCustomersCount: number;
  billsCount: number;
  totalSalesRupees: number;
  pointsIssued: number;
  rewardsRedeemed: number;
  pointsRedeemed: number;
  rewardExpenseRupees: number;
  manualExpenseRupees: number;
  totalExpenseRupees: number;
  activePointsLiability: number;
  estimatedLiabilityRupees: number;
  blockedAttempts: number;
}

export interface StaffMember {
  id: string;
  shopId: string | null;
  shopName?: string | null;
  name: string;
  email: string;
  role: StaffRole;
  active: boolean;
  createdAt: string;
}

export interface StaffWithHash extends StaffMember {
  passwordHash: string;
}

export interface Wallet {
  id: string;
  customerId: string;
  shopId: string;
  pointsBalance: number;
  updatedAt: string;
}

export interface Transaction {
  id: string;
  walletId: string;
  customerId: string;
  customerName?: string;
  customerQrCodeId?: string;
  shopId: string;
  shopName?: string;
  staffId: string | null;
  staffName: string;
  type: TransactionType;
  billNumber: string | null;
  amountRupees: number;
  expenseRupees: number;
  points: number;
  rewardId: string | null;
  rewardTitle: string | null;
  referenceTxId: string | null;
  note: string | null;
  expiresAt: string | null;
  remainingPoints: number;
  cancelled: boolean;
  createdAt: string;
}

export interface ActivityLog {
  id: string;
  shopId: string | null;
  shopName?: string | null;
  actorName: string;
  actorRole: string;
  action: string;
  success: boolean;
  details: string;
  createdAt: string;
}

export interface OtpRecord {
  id: string;
  purpose: OtpPurpose;
  mobileNumber: string;
  customerId: string | null;
  shopId: string | null;
  rewardId: string | null;
  codeHash: string;
  devPlainCode: string | null;
  attempts: number;
  consumedAt: string | null;
  expiresAt: string;
  createdAt: string;
}

export interface SessionUser {
  id: string;
  role: UserRole;
  name: string;
  shopId: string | null;
  shopName?: string | null;
  qrCodeId?: string;
  mobileNumber?: string;
  email?: string;
}

export interface ShopWalletSummary {
  shop: Shop;
  pointsBalance: number;
  rewards: Reward[];
  expiringSoonPoints: number;
}

export interface EarnPointsResult {
  transaction: Transaction;
  walletBalance: number;
  idempotentReplay: boolean;
}

export interface RedeemPointsResult {
  transaction: Transaction;
  walletBalance: number;
  reward: Reward;
}

export interface CancelBillResult {
  transaction: Transaction;
  walletBalance: number;
}

export interface ExpirePointsResult {
  expiredTransactionsCount: number;
  totalPointsExpired: number;
}

export interface PurgeOldDataResult {
  transactionsRemoved: number;
  expensesRemoved: number;
  logsRemoved: number;
  cutoffIso: string;
}

export interface DateRangeFilter {
  fromIso?: string;
  toIso?: string;
  fromDate?: string;
  toDate?: string;
}
