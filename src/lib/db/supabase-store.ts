import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { DomainError, type LoyaltyStore } from './index';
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

type Row = Record<string, unknown>;

export class SupabaseLoyaltyStore implements LoyaltyStore {
  readonly driver = 'supabase' as const;
  private client: SupabaseClient;
  private lastAutoPurgeAt = 0;

  constructor() {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !serviceKey) {
      throw new Error(
        'NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required when DB_DRIVER=supabase.'
      );
    }
    this.client = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  private mapShop(r: Row): Shop {
    return {
      id: String(r.id),
      name: String(r.name),
      rupeesPerPoint: Number(r.rupees_per_point),
      pointsExpiryDays: r.points_expiry_days == null ? null : Number(r.points_expiry_days),
      active: Boolean(r.active),
      createdAt: String(r.created_at),
    };
  }

  private mapReward(r: Row): Reward {
    return {
      id: String(r.id),
      shopId: String(r.shop_id),
      title: String(r.title),
      description: String(r.description || ''),
      pointsCost: Number(r.points_cost),
      costRupees: Number(r.cost_rupees || 0),
      active: Boolean(r.active),
      createdAt: String(r.created_at),
    };
  }

  private mapExpense(r: Row): CafeExpense {
    const shopObj = r.shops as Row | null | undefined;
    return {
      id: String(r.id),
      shopId: String(r.shop_id),
      shopName: shopObj?.name ? String(shopObj.name) : undefined,
      category: r.category as ExpenseCategory,
      title: String(r.title),
      amountRupees: Number(r.amount_rupees),
      expenseDate: String(r.expense_date),
      note: r.note == null ? null : String(r.note),
      recordedById: r.recorded_by_id == null ? null : String(r.recorded_by_id),
      recordedByName: String(r.recorded_by_name),
      createdAt: String(r.created_at),
    };
  }

  private mapCustomer(r: Row): Customer {
    return {
      id: String(r.id),
      name: String(r.name),
      mobileNumber: String(r.mobile_number),
      qrCodeId: String(r.qr_code_id),
      consentAcceptedAt: String(r.consent_accepted_at),
      createdAt: String(r.created_at),
    };
  }

  private mapStaff(r: Row): StaffMember {
    const shopObj = r.shops as Row | null | undefined;
    return {
      id: String(r.id),
      shopId: r.shop_id == null ? null : String(r.shop_id),
      shopName: shopObj?.name ? String(shopObj.name) : null,
      name: String(r.name),
      email: String(r.email),
      role: r.role as StaffRole,
      active: Boolean(r.active),
      createdAt: String(r.created_at),
    };
  }

  private mapTransaction(r: Row): Transaction {
    const cust = r.customers as Row | null | undefined;
    const shop = r.shops as Row | null | undefined;
    return {
      id: String(r.id),
      walletId: String(r.wallet_id),
      customerId: String(r.customer_id),
      customerName: cust?.name ? String(cust.name) : undefined,
      customerQrCodeId: cust?.qr_code_id ? String(cust.qr_code_id) : undefined,
      shopId: String(r.shop_id),
      shopName: shop?.name ? String(shop.name) : undefined,
      staffId: r.staff_id == null ? null : String(r.staff_id),
      staffName: String(r.staff_name),
      type: r.type as Transaction['type'],
      billNumber: r.bill_number == null ? null : String(r.bill_number),
      amountRupees: Number(r.amount_rupees),
      expenseRupees: Number(r.expense_rupees || 0),
      points: Number(r.points),
      rewardId: r.reward_id == null ? null : String(r.reward_id),
      rewardTitle: r.reward_title == null ? null : String(r.reward_title),
      referenceTxId: r.reference_tx_id == null ? null : String(r.reference_tx_id),
      note: r.note == null ? null : String(r.note),
      expiresAt: r.expires_at == null ? null : String(r.expires_at),
      remainingPoints: Number(r.remaining_points || 0),
      cancelled: Boolean(r.cancelled),
      createdAt: String(r.created_at),
    };
  }

  private mapOtp(r: Row): OtpRecord {
    return {
      id: String(r.id),
      purpose: r.purpose as OtpPurpose,
      mobileNumber: String(r.mobile_number),
      customerId: r.customer_id == null ? null : String(r.customer_id),
      shopId: r.shop_id == null ? null : String(r.shop_id),
      rewardId: r.reward_id == null ? null : String(r.reward_id),
      codeHash: String(r.code_hash),
      devPlainCode: r.dev_plain_code == null ? null : String(r.dev_plain_code),
      attempts: Number(r.attempts),
      consumedAt: r.consumed_at == null ? null : String(r.consumed_at),
      expiresAt: String(r.expires_at),
      createdAt: String(r.created_at),
    };
  }

  async listShops(includeInactive = false): Promise<Shop[]> {
    let q = this.client.from('shops').select('*').order('created_at', { ascending: true });
    if (!includeInactive) q = q.eq('active', true);
    const { data, error } = await q;
    if (error) throw new DomainError('DB_ERROR', error.message, 500);
    return (data ?? []).map((r) => this.mapShop(r as Row));
  }

  async getShopById(shopId: string): Promise<Shop | null> {
    const { data } = await this.client.from('shops').select('*').eq('id', shopId).maybeSingle();
    return data ? this.mapShop(data as Row) : null;
  }

  async createShop(input: {
    name: string;
    rupeesPerPoint: number;
    pointsExpiryDays: number | null;
    defaultRewardTitle: string;
    defaultRewardPointsCost: number;
    defaultRewardCostRupees?: number;
    owner?: { name: string; email: string; passwordHash: string };
  }): Promise<{ shop: Shop; reward: Reward; owner?: StaffMember }> {
    const { data: shopData, error: shopErr } = await this.client
      .from('shops')
      .insert({
        name: input.name,
        rupees_per_point: input.rupeesPerPoint,
        points_expiry_days: input.pointsExpiryDays,
      })
      .select('*')
      .single();
    if (shopErr) {
      throw new DomainError('DUPLICATE_SHOP', shopErr.message, 409);
    }
    const shop = this.mapShop(shopData as Row);

    const reward = await this.createReward({
      shopId: shop.id,
      title: input.defaultRewardTitle,
      description: '',
      pointsCost: input.defaultRewardPointsCost,
      costRupees: input.defaultRewardCostRupees ?? 50,
    });

    let owner: StaffMember | undefined;
    if (input.owner) {
      owner = await this.createStaff({
        shopId: shop.id,
        name: input.owner.name,
        email: input.owner.email,
        passwordHash: input.owner.passwordHash,
        role: 'shop_owner',
      });
    }
    return { shop, reward, owner };
  }

  async updateShop(
    shopId: string,
    patch: {
      name?: string;
      rupeesPerPoint?: number;
      pointsExpiryDays?: number | null;
      active?: boolean;
    }
  ): Promise<Shop> {
    const updatePayload: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (patch.name !== undefined) updatePayload.name = patch.name;
    if (patch.rupeesPerPoint !== undefined) updatePayload.rupees_per_point = patch.rupeesPerPoint;
    if (patch.pointsExpiryDays !== undefined) updatePayload.points_expiry_days = patch.pointsExpiryDays;
    if (patch.active !== undefined) updatePayload.active = patch.active;

    const { data, error } = await this.client
      .from('shops')
      .update(updatePayload)
      .eq('id', shopId)
      .select('*')
      .single();
    if (error || !data) throw new DomainError('SHOP_UPDATE_FAILED', error?.message || 'Shop not found', 400);
    return this.mapShop(data as Row);
  }

  async listRewards(shopId: string, includeInactive = false): Promise<Reward[]> {
    let q = this.client
      .from('rewards')
      .select('*')
      .eq('shop_id', shopId)
      .order('points_cost', { ascending: true });
    if (!includeInactive) q = q.eq('active', true);
    const { data, error } = await q;
    if (error) throw new DomainError('DB_ERROR', error.message, 500);
    return (data ?? []).map((r) => this.mapReward(r as Row));
  }

  async getRewardById(rewardId: string): Promise<Reward | null> {
    const { data } = await this.client.from('rewards').select('*').eq('id', rewardId).maybeSingle();
    return data ? this.mapReward(data as Row) : null;
  }

  async createReward(input: {
    shopId: string;
    title: string;
    description: string;
    pointsCost: number;
    costRupees?: number;
  }): Promise<Reward> {
    const { data, error } = await this.client
      .from('rewards')
      .insert({
        shop_id: input.shopId,
        title: input.title,
        description: input.description,
        points_cost: input.pointsCost,
        cost_rupees: input.costRupees ?? 0,
      })
      .select('*')
      .single();
    if (error || !data) throw new DomainError('DB_ERROR', error?.message || 'Failed to create reward', 400);
    return this.mapReward(data as Row);
  }

  async updateReward(
    rewardId: string,
    expectedShopId: string | null,
    patch: {
      title?: string;
      description?: string;
      pointsCost?: number;
      costRupees?: number;
      active?: boolean;
    }
  ): Promise<Reward> {
    const existing = await this.getRewardById(rewardId);
    if (!existing) throw new DomainError('REWARD_NOT_FOUND', 'Reward not found.', 404);
    if (expectedShopId !== null && existing.shopId !== expectedShopId) {
      throw new DomainError('FORBIDDEN_SHOP', 'You cannot modify rewards from another shop.', 403);
    }
    const updatePayload: Record<string, unknown> = {};
    if (patch.title !== undefined) updatePayload.title = patch.title;
    if (patch.description !== undefined) updatePayload.description = patch.description;
    if (patch.pointsCost !== undefined) updatePayload.points_cost = patch.pointsCost;
    if (patch.costRupees !== undefined) updatePayload.cost_rupees = patch.costRupees;
    if (patch.active !== undefined) updatePayload.active = patch.active;

    const { data, error } = await this.client
      .from('rewards')
      .update(updatePayload)
      .eq('id', rewardId)
      .select('*')
      .single();
    if (error || !data) throw new DomainError('DB_ERROR', error?.message || 'Update failed', 400);
    return this.mapReward(data as Row);
  }

  async listExpenses(
    shopId?: string,
    limit = 200,
    dateRange?: DateRangeFilter
  ): Promise<CafeExpense[]> {
    let q = this.client
      .from('cafe_expenses')
      .select('*, shops(name)')
      .order('expense_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(Math.min(limit, 500));
    if (shopId) q = q.eq('shop_id', shopId);
    if (dateRange?.fromDate) q = q.gte('expense_date', dateRange.fromDate);
    if (dateRange?.toDate) q = q.lte('expense_date', dateRange.toDate);
    const { data } = await q;
    return (data ?? []).map((r) => this.mapExpense(r as Row));
  }

  async createExpense(input: {
    shopId: string;
    category: ExpenseCategory;
    title: string;
    amountRupees: number;
    expenseDate?: string;
    note?: string | null;
    recordedById: string;
    recordedByName: string;
  }): Promise<CafeExpense> {
    const { data, error } = await this.client
      .from('cafe_expenses')
      .insert({
        shop_id: input.shopId,
        category: input.category,
        title: input.title,
        amount_rupees: input.amountRupees,
        expense_date: input.expenseDate || new Date().toISOString().slice(0, 10),
        note: input.note ?? null,
        recorded_by_id: input.recordedById,
        recorded_by_name: input.recordedByName,
      })
      .select('*, shops(name)')
      .single();
    if (error || !data) throw new DomainError('DB_ERROR', error?.message || 'Failed to record expense', 400);
    return this.mapExpense(data as Row);
  }

  async deleteExpense(expenseId: string, expectedShopId: string | null): Promise<void> {
    const { data } = await this.client
      .from('cafe_expenses')
      .select('id, shop_id')
      .eq('id', expenseId)
      .maybeSingle();
    if (!data) throw new DomainError('EXPENSE_NOT_FOUND', 'Expense entry not found.', 404);
    if (expectedShopId !== null && String((data as Row).shop_id) !== expectedShopId) {
      throw new DomainError('FORBIDDEN_SHOP', 'You cannot delete expenses from another cafe.', 403);
    }
    await this.client.from('cafe_expenses').delete().eq('id', expenseId);
  }

  private mapMenuItem(r: Row): MenuItem {
    return {
      id: String(r.id),
      shopId: String(r.shop_id),
      name: String(r.name),
      category: String(r.category),
      description: String(r.description || ''),
      priceRupees: Number(r.price_rupees),
      imageUrl: String(r.image_url),
      dietary: (r.dietary as MenuDietary) || 'veg',
      badge: r.badge == null ? null : String(r.badge),
      available: Boolean(r.available),
      sortOrder: Number(r.sort_order || 0),
      createdAt: String(r.created_at),
    };
  }

  async listMenuItems(shopId: string, onlyAvailable = false): Promise<MenuItem[]> {
    let q = this.client
      .from('menu_items')
      .select('*')
      .eq('shop_id', shopId)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });
    if (onlyAvailable) q = q.eq('available', true);
    const { data } = await q;
    return (data ?? []).map((r) => this.mapMenuItem(r as Row));
  }

  async createMenuItem(input: {
    shopId: string;
    name: string;
    category: string;
    description: string;
    priceRupees: number;
    imageUrl: string;
    dietary: MenuDietary;
    badge?: string | null;
  }): Promise<MenuItem> {
    const { data, error } = await this.client
      .from('menu_items')
      .insert({
        shop_id: input.shopId,
        name: input.name,
        category: input.category,
        description: input.description,
        price_rupees: input.priceRupees,
        image_url: input.imageUrl,
        dietary: input.dietary,
        badge: input.badge ?? null,
      })
      .select('*')
      .single();
    if (error || !data) throw new DomainError('DB_ERROR', error?.message || 'Failed to add menu item', 400);
    return this.mapMenuItem(data as Row);
  }

  async bulkCreateMenuItems(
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
    replaceExisting = false
  ): Promise<MenuItem[]> {
    if (replaceExisting) {
      await this.client.from('menu_items').delete().eq('shop_id', shopId);
    }
    if (items.length > 0) {
      const payload = items.map((it, idx) => ({
        shop_id: shopId,
        name: it.name,
        category: it.category,
        description: it.description,
        price_rupees: it.priceRupees,
        image_url: it.imageUrl,
        dietary: it.dietary,
        badge: it.badge ?? null,
        sort_order: idx + 1,
      }));
      const { error } = await this.client.from('menu_items').insert(payload);
      if (error) throw new DomainError('DB_ERROR', error.message, 400);
    }
    return this.listMenuItems(shopId, false);
  }

  async updateMenuItem(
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
  ): Promise<MenuItem> {
    const { data: existing } = await this.client
      .from('menu_items')
      .select('*')
      .eq('id', itemId)
      .maybeSingle();
    if (!existing) throw new DomainError('MENU_ITEM_NOT_FOUND', 'Menu item not found.', 404);
    if (expectedShopId !== null && String((existing as Row).shop_id) !== expectedShopId) {
      throw new DomainError('FORBIDDEN_SHOP', 'You cannot modify menu items from another cafe.', 403);
    }

    const updatePayload: Record<string, unknown> = {};
    if (patch.name !== undefined) updatePayload.name = patch.name;
    if (patch.category !== undefined) updatePayload.category = patch.category;
    if (patch.description !== undefined) updatePayload.description = patch.description;
    if (patch.priceRupees !== undefined) updatePayload.price_rupees = patch.priceRupees;
    if (patch.imageUrl !== undefined) updatePayload.image_url = patch.imageUrl;
    if (patch.dietary !== undefined) updatePayload.dietary = patch.dietary;
    if (patch.badge !== undefined) updatePayload.badge = patch.badge;
    if (patch.available !== undefined) updatePayload.available = patch.available;

    const { data, error } = await this.client
      .from('menu_items')
      .update(updatePayload)
      .eq('id', itemId)
      .select('*')
      .single();
    if (error || !data) throw new DomainError('DB_ERROR', error?.message || 'Update failed', 400);
    return this.mapMenuItem(data as Row);
  }

  async deleteMenuItem(itemId: string, expectedShopId: string | null): Promise<void> {
    const { data } = await this.client
      .from('menu_items')
      .select('id, shop_id')
      .eq('id', itemId)
      .maybeSingle();
    if (!data) throw new DomainError('MENU_ITEM_NOT_FOUND', 'Menu item not found.', 404);
    if (expectedShopId !== null && String((data as Row).shop_id) !== expectedShopId) {
      throw new DomainError('FORBIDDEN_SHOP', 'You cannot delete menu items from another cafe.', 403);
    }
    await this.client.from('menu_items').delete().eq('id', itemId);
  }

  private mapMenuOrder(r: Row): MenuOrder {
    const shopObj = r.shops as Row | null | undefined;
    const rawItems = r.items_json;
    const items = Array.isArray(rawItems) ? (rawItems as MenuOrderItem[]) : [];
    return {
      id: String(r.id),
      orderCode: String(r.order_code),
      shopId: String(r.shop_id),
      shopName: shopObj?.name ? String(shopObj.name) : undefined,
      customerName: String(r.customer_name),
      tableNumber: String(r.table_number),
      mobileNumber: r.mobile_number == null ? null : String(r.mobile_number),
      note: r.note == null ? null : String(r.note),
      items,
      totalRupees: Number(r.total_rupees),
      status: r.status as MenuOrderStatus,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    };
  }

  async createMenuOrder(input: {
    shopId: string;
    orderCode: string;
    customerName: string;
    tableNumber: string;
    mobileNumber?: string | null;
    note?: string | null;
    items: MenuOrderItem[];
    totalRupees: number;
  }): Promise<MenuOrder> {
    const { data, error } = await this.client
      .from('menu_orders')
      .insert({
        order_code: input.orderCode,
        shop_id: input.shopId,
        customer_name: input.customerName,
        table_number: input.tableNumber,
        mobile_number: input.mobileNumber ?? null,
        note: input.note ?? null,
        items_json: input.items,
        total_rupees: input.totalRupees,
        status: 'pending',
      })
      .select('*, shops(name)')
      .single();
    if (error || !data) throw new DomainError('DB_ERROR', error?.message || 'Failed to place order', 400);
    return this.mapMenuOrder(data as Row);
  }

  async listMenuOrders(shopId: string, limit = 100): Promise<MenuOrder[]> {
    const { data } = await this.client
      .from('menu_orders')
      .select('*, shops(name)')
      .eq('shop_id', shopId)
      .order('created_at', { ascending: false })
      .limit(Math.min(limit, 250));
    return (data ?? []).map((r) => this.mapMenuOrder(r as Row));
  }

  async getMenuOrderById(orderId: string, shopId?: string): Promise<MenuOrder | null> {
    let q = this.client.from('menu_orders').select('*, shops(name)').eq('id', orderId);
    if (shopId) q = q.eq('shop_id', shopId);
    const { data } = await q.maybeSingle();
    return data ? this.mapMenuOrder(data as Row) : null;
  }

  async updateMenuOrderStatus(
    orderId: string,
    expectedShopId: string | null,
    status: MenuOrderStatus
  ): Promise<MenuOrder> {
    const existing = await this.getMenuOrderById(orderId);
    if (!existing) throw new DomainError('ORDER_NOT_FOUND', 'Order not found.', 404);
    if (expectedShopId !== null && existing.shopId !== expectedShopId) {
      throw new DomainError('FORBIDDEN_SHOP', 'You cannot update orders from another cafe.', 403);
    }
    const { data, error } = await this.client
      .from('menu_orders')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', orderId)
      .select('*, shops(name)')
      .single();
    if (error || !data) throw new DomainError('DB_ERROR', error?.message || 'Failed to update order', 400);
    return this.mapMenuOrder(data as Row);
  }

  async listCustomers(): Promise<Customer[]> {
    const { data } = await this.client
      .from('customers')
      .select('*')
      .order('created_at', { ascending: false });
    return (data ?? []).map((r) => this.mapCustomer(r as Row));
  }

  async getCustomerById(customerId: string): Promise<Customer | null> {
    const { data } = await this.client.from('customers').select('*').eq('id', customerId).maybeSingle();
    return data ? this.mapCustomer(data as Row) : null;
  }

  async getCustomerByMobile(mobileNumber: string): Promise<Customer | null> {
    const { data } = await this.client
      .from('customers')
      .select('*')
      .eq('mobile_number', mobileNumber.trim())
      .maybeSingle();
    return data ? this.mapCustomer(data as Row) : null;
  }

  async findCustomerByQrOrMobile(query: string): Promise<Customer | null> {
    const cleaned = query.trim();
    // Strictly validate input to prevent PostgREST filter injection
    if (/^[0-9]{10}$/.test(cleaned)) {
      const { data } = await this.client
        .from('customers')
        .select('*')
        .eq('mobile_number', cleaned)
        .maybeSingle();
      return data ? this.mapCustomer(data as Row) : null;
    }
    if (/^LP-[A-Z0-9]{6,12}$/i.test(cleaned)) {
      const { data } = await this.client
        .from('customers')
        .select('*')
        .eq('qr_code_id', cleaned.toUpperCase())
        .maybeSingle();
      return data ? this.mapCustomer(data as Row) : null;
    }
    return null;
  }

  async createCustomer(input: {
    name: string;
    mobileNumber: string;
    qrCodeId: string;
  }): Promise<Customer> {
    const { data, error } = await this.client
      .from('customers')
      .insert({
        name: input.name,
        mobile_number: input.mobileNumber,
        qr_code_id: input.qrCodeId,
      })
      .select('*')
      .single();
    if (error || !data) {
      throw new DomainError('DUPLICATE_MOBILE', 'This mobile number is already registered.', 409);
    }
    return this.mapCustomer(data as Row);
  }

  async getWalletBalance(customerId: string, shopId: string): Promise<number> {
    const { data } = await this.client
      .from('wallets')
      .select('points_balance')
      .eq('customer_id', customerId)
      .eq('shop_id', shopId)
      .maybeSingle();
    return data ? Number((data as Row).points_balance) : 0;
  }

  async getCustomerWalletSummaries(customerId: string): Promise<ShopWalletSummary[]> {
    const shops = await this.listShops(false);
    const summaries: ShopWalletSummary[] = [];
    for (const shop of shops) {
      const [pointsBalance, rewards] = await Promise.all([
        this.getWalletBalance(customerId, shop.id),
        this.listRewards(shop.id, false),
      ]);
      summaries.push({ shop, pointsBalance, rewards, expiringSoonPoints: 0 });
    }
    return summaries;
  }

  async listShopCustomers(shopId: string): Promise<ShopCustomerSummary[]> {
    const [{ data: wallets }, txs] = await Promise.all([
      this.client
        .from('wallets')
        .select('points_balance, customer_id, customers(name, qr_code_id, mobile_number)')
        .eq('shop_id', shopId),
      this.listTransactions({ shopId, limit: 500 }),
    ]);

    return (wallets ?? []).map((w) => {
      const row = w as Row;
      const cust = (row.customers || {}) as Row;
      const cid = String(row.customer_id);
      const custEarns = txs.filter((t) => t.customerId === cid && t.type === 'earn' && !t.cancelled);
      return {
        customerId: cid,
        name: String(cust.name || 'Customer'),
        qrCodeId: String(cust.qr_code_id || ''),
        maskedMobile: `******${String(cust.mobile_number || '').slice(-4)}`,
        pointsBalance: Number(row.points_balance || 0),
        visitsCount: custEarns.length,
        totalSpendRupees: custEarns.reduce((a, t) => a + t.amountRupees, 0),
        lastVisitAt: custEarns[0]?.createdAt ?? null,
      };
    });
  }

  async getStaffByEmail(email: string): Promise<StaffWithHash | null> {
    const { data } = await this.client
      .from('staff')
      .select('*, shops(name)')
      .ilike('email', email.trim())
      .maybeSingle();
    if (!data) return null;
    const row = data as Row;
    return { ...this.mapStaff(row), passwordHash: String(row.password_hash) };
  }

  async getStaffById(staffId: string): Promise<StaffMember | null> {
    const { data } = await this.client
      .from('staff')
      .select('*, shops(name)')
      .eq('id', staffId)
      .maybeSingle();
    return data ? this.mapStaff(data as Row) : null;
  }

  async listStaff(shopId?: string): Promise<StaffMember[]> {
    let q = this.client.from('staff').select('*, shops(name)').order('created_at', { ascending: true });
    if (shopId) q = q.eq('shop_id', shopId);
    const { data } = await q;
    return (data ?? []).map((r) => this.mapStaff(r as Row));
  }

  async createStaff(input: {
    shopId: string | null;
    name: string;
    email: string;
    passwordHash: string;
    role: StaffRole;
  }): Promise<StaffMember> {
    const { data, error } = await this.client
      .from('staff')
      .insert({
        shop_id: input.shopId,
        name: input.name,
        email: input.email.toLowerCase(),
        password_hash: input.passwordHash,
        role: input.role,
      })
      .select('*, shops(name)')
      .single();
    if (error || !data) throw new DomainError('DUPLICATE_EMAIL', error?.message || 'Staff creation failed', 409);
    return this.mapStaff(data as Row);
  }

  async updateStaff(
    staffId: string,
    expectedShopId: string | null,
    patch: { name?: string; active?: boolean; passwordHash?: string }
  ): Promise<StaffMember> {
    const existing = await this.getStaffById(staffId);
    if (!existing) throw new DomainError('STAFF_NOT_FOUND', 'Staff not found.', 404);
    if (expectedShopId !== null && existing.shopId !== expectedShopId) {
      throw new DomainError('FORBIDDEN_SHOP', 'You cannot modify staff from another shop.', 403);
    }
    if (expectedShopId !== null && existing.role !== 'cashier') {
      throw new DomainError('FORBIDDEN_ROLE', 'Shop owners can only manage cashier accounts.', 403);
    }
    const updatePayload: Record<string, unknown> = {};
    if (patch.name !== undefined) updatePayload.name = patch.name;
    if (patch.active !== undefined) updatePayload.active = patch.active;
    if (patch.passwordHash !== undefined) updatePayload.password_hash = patch.passwordHash;

    const { data, error } = await this.client
      .from('staff')
      .update(updatePayload)
      .eq('id', staffId)
      .select('*, shops(name)')
      .single();
    if (error || !data) throw new DomainError('DB_ERROR', error?.message || 'Failed to update staff', 400);
    return this.mapStaff(data as Row);
  }

  async listCashierPerformance(
    shopId: string,
    dateRange?: DateRangeFilter
  ): Promise<CashierPerformanceSummary[]> {
    const [members, txs] = await Promise.all([
      this.listStaff(shopId),
      this.listTransactions({
        shopId,
        fromIso: dateRange?.fromIso,
        toIso: dateRange?.toIso,
        limit: 500,
      }),
    ]);
    return members.map((m) => {
      const mEarns = txs.filter((t) => t.staffId === m.id && t.type === 'earn' && !t.cancelled);
      const mRedeems = txs.filter((t) => t.staffId === m.id && t.type === 'redeem');
      return {
        staffId: m.id,
        staffName: m.name,
        email: m.email,
        active: m.active,
        billsCount: mEarns.length,
        salesRupees: mEarns.reduce((a, t) => a + t.amountRupees, 0),
        pointsIssued: mEarns.reduce((a, t) => a + t.points, 0),
        redemptionsCount: mRedeems.length,
        rewardExpenseRupees: mRedeems.reduce((a, t) => a + t.expenseRupees, 0),
      };
    });
  }

  async createOtp(input: {
    purpose: OtpPurpose;
    mobileNumber: string;
    customerId?: string | null;
    shopId?: string | null;
    rewardId?: string | null;
    codeHash: string;
    devPlainCode?: string | null;
    ttlSeconds?: number;
  }): Promise<OtpRecord> {
    const expiresAt = new Date(Date.now() + (input.ttlSeconds ?? 300) * 1000).toISOString();
    const { data, error } = await this.client
      .from('otp_codes')
      .insert({
        purpose: input.purpose,
        mobile_number: input.mobileNumber,
        customer_id: input.customerId ?? null,
        shop_id: input.shopId ?? null,
        reward_id: input.rewardId ?? null,
        code_hash: input.codeHash,
        dev_plain_code: input.devPlainCode ?? null,
        expires_at: expiresAt,
      })
      .select('*')
      .single();
    if (error || !data) throw new DomainError('DB_ERROR', error?.message || 'OTP creation failed', 500);
    return this.mapOtp(data as Row);
  }

  async verifyAndConsumeOtp(input: {
    purpose: OtpPurpose;
    mobileNumber: string;
    codeHash: string;
    shopId?: string | null;
    rewardId?: string | null;
  }): Promise<OtpRecord> {
    const { data, error } = await this.client.rpc('verify_and_consume_otp_rpc', {
      p_purpose: input.purpose,
      p_mobile_number: input.mobileNumber,
      p_code_hash: input.codeHash,
      p_shop_id: input.shopId ?? null,
      p_reward_id: input.rewardId ?? null,
    });

    if (error) {
      throw new DomainError('OTP_VERIFY_FAILED', 'OTP verification failed.', 400);
    }

    const res = data as { ok: boolean; code?: string; record?: Row } | null;
    if (!res || !res.ok || !res.record) {
      const code = res?.code || 'OTP_INVALID';
      if (code === 'OTP_NOT_FOUND') {
        throw new DomainError('OTP_NOT_FOUND', 'No active OTP found. Request a new one.', 400);
      }
      if (code === 'OTP_EXPIRED') {
        throw new DomainError('OTP_EXPIRED', 'OTP has expired. Request a new one.', 400);
      }
      if (code === 'OTP_LOCKED') {
        throw new DomainError('OTP_LOCKED', 'Too many wrong OTP attempts. Request a new OTP.', 429);
      }
      if (code === 'OTP_REWARD_MISMATCH') {
        throw new DomainError('OTP_REWARD_MISMATCH', 'This OTP was issued for a different reward.', 400);
      }
      throw new DomainError('OTP_INVALID', 'Wrong OTP. Please try again.', 400);
    }

    return this.mapOtp(res.record);
  }

  async listActiveCustomerOtps(customerId: string) {
    const { data } = await this.client
      .from('otp_codes')
      .select('id, shop_id, dev_plain_code, expires_at, shops(name), rewards(title)')
      .eq('customer_id', customerId)
      .eq('purpose', 'redeem_approval')
      .is('consumed_at', null)
      .not('dev_plain_code', 'is', null)
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false });

    return (data ?? []).map((r) => {
      const row = r as Row;
      return {
        id: String(row.id),
        shopId: String(row.shop_id),
        shopName: String((row.shops as Row | null)?.name || 'Shop'),
        rewardTitle: String((row.rewards as Row | null)?.title || 'Reward'),
        devPlainCode: String(row.dev_plain_code),
        expiresAt: String(row.expires_at),
      };
    });
  }

  async earnPoints(input: {
    shopId: string;
    customerId: string;
    staffId: string;
    staffName: string;
    billNumber: string;
    amountRupees: number;
    note?: string | null;
    idempotencyKey?: string | null;
  }): Promise<EarnPointsResult> {
    const { data, error } = await this.client.rpc('earn_points_rpc', {
      p_shop_id: input.shopId,
      p_customer_id: input.customerId,
      p_staff_id: input.staffId,
      p_staff_name: input.staffName,
      p_bill_number: input.billNumber,
      p_amount_rupees: input.amountRupees,
      p_note: input.note ?? null,
      p_idempotency_key: input.idempotencyKey ?? null,
    });
    if (error) {
      if (error.message.includes('DUPLICATE_BILL')) {
        throw new DomainError('DUPLICATE_BILL', `Bill ${input.billNumber} was already used at this shop.`, 409);
      }
      if (error.message.includes('AMOUNT_TOO_SMALL')) {
        throw new DomainError('AMOUNT_TOO_SMALL', 'Amount is too small to earn 1 point.', 400);
      }
      throw new DomainError('EARN_FAILED', error.message, 400);
    }
    const payload = data as { transaction: Row; walletBalance: number };
    return {
      transaction: this.mapTransaction(payload.transaction),
      walletBalance: Number(payload.walletBalance),
      idempotentReplay: false,
    };
  }

  async redeemPoints(input: {
    shopId: string;
    customerId: string;
    staffId: string;
    staffName: string;
    rewardId: string;
  }): Promise<RedeemPointsResult> {
    const reward = await this.getRewardById(input.rewardId);
    if (!reward) throw new DomainError('REWARD_NOT_FOUND', 'Reward not found.', 404);

    const { data, error } = await this.client.rpc('redeem_points_rpc', {
      p_shop_id: input.shopId,
      p_customer_id: input.customerId,
      p_staff_id: input.staffId,
      p_staff_name: input.staffName,
      p_reward_id: input.rewardId,
    });
    if (error) {
      if (error.message.includes('INSUFFICIENT_POINTS')) {
        throw new DomainError('INSUFFICIENT_POINTS', 'Not enough points for this reward.', 400);
      }
      throw new DomainError('REDEEM_FAILED', error.message, 400);
    }
    const payload = data as { transaction: Row; walletBalance: number };
    return {
      transaction: this.mapTransaction(payload.transaction),
      walletBalance: Number(payload.walletBalance),
      reward,
    };
  }

  async cancelBill(input: {
    transactionId: string;
    expectedShopId: string | null;
    staffId: string;
    staffName: string;
    reason?: string | null;
  }): Promise<CancelBillResult> {
    const { data, error } = await this.client.rpc('cancel_bill_rpc', {
      p_transaction_id: input.transactionId,
      p_expected_shop_id: input.expectedShopId,
      p_staff_id: input.staffId,
      p_staff_name: input.staffName,
      p_reason: input.reason ?? 'Bill cancelled',
    });
    if (error) {
      if (error.message.includes('FORBIDDEN_SHOP')) {
        throw new DomainError('FORBIDDEN_SHOP', 'You cannot cancel bills from another shop.', 403);
      }
      if (error.message.includes('POINTS_ALREADY_REDEEMED')) {
        throw new DomainError('POINTS_ALREADY_REDEEMED', 'Cannot cancel bill: its points were already redeemed.', 409);
      }
      throw new DomainError('CANCEL_FAILED', error.message, 400);
    }
    const payload = data as { transaction: Row; walletBalance: number };
    return {
      transaction: this.mapTransaction(payload.transaction),
      walletBalance: Number(payload.walletBalance),
    };
  }

  async expirePoints(): Promise<ExpirePointsResult> {
    return { expiredTransactionsCount: 0, totalPointsExpired: 0 };
  }

  async purgeOldData(retentionDays = 30): Promise<PurgeOldDataResult> {
    const { data, error } = await this.client.rpc('purge_old_data_rpc', {
      p_retention_days: retentionDays,
    });
    if (error || !data) {
      return {
        transactionsRemoved: 0,
        expensesRemoved: 0,
        logsRemoved: 0,
        cutoffIso: new Date(Date.now() - retentionDays * 86400 * 1000).toISOString(),
      };
    }
    const payload = data as Row;
    return {
      transactionsRemoved: Number(payload.transactionsRemoved || 0),
      expensesRemoved: Number(payload.expensesRemoved || 0),
      logsRemoved: Number(payload.logsRemoved || 0),
      cutoffIso: String(payload.cutoffIso || new Date().toISOString()),
    };
  }

  async maybeAutoPurge(retentionDays = 30): Promise<void> {
    const now = Date.now();
    if (now - this.lastAutoPurgeAt < 10 * 60 * 1000) return;
    this.lastAutoPurgeAt = now;
    await this.purgeOldData(retentionDays);
  }

  async listTransactions(filters?: {
    shopId?: string;
    customerId?: string;
    search?: string;
    fromIso?: string;
    toIso?: string;
    limit?: number;
  }): Promise<Transaction[]> {
    let q = this.client
      .from('transactions')
      .select('*, customers(name, qr_code_id), shops(name)')
      .order('created_at', { ascending: false })
      .limit(Math.min(filters?.limit ?? 200, 500));
    if (filters?.shopId) q = q.eq('shop_id', filters.shopId);
    if (filters?.customerId) q = q.eq('customer_id', filters.customerId);
    if (filters?.fromIso) q = q.gte('created_at', filters.fromIso);
    if (filters?.toIso) q = q.lte('created_at', filters.toIso);
    const { data } = await q;
    let items = (data ?? []).map((r) => this.mapTransaction(r as Row));
    if (filters?.search?.trim()) {
      const s = filters.search.trim().toLowerCase();
      items = items.filter((t) =>
        [t.billNumber, t.customerQrCodeId, t.customerName, t.staffName, t.type]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(s)
      );
    }
    return items;
  }

  async recordLog(input: {
    shopId?: string | null;
    actorName: string;
    actorRole: string;
    action: string;
    success: boolean;
    details: string;
  }): Promise<ActivityLog> {
    const { data } = await this.client
      .from('activity_logs')
      .insert({
        shop_id: input.shopId ?? null,
        actor_name: input.actorName,
        actor_role: input.actorRole,
        action: input.action,
        success: input.success,
        details: input.details,
      })
      .select('*')
      .single();
    const row = (data || {}) as Row;
    return {
      id: String(row.id || ''),
      shopId: input.shopId ?? null,
      actorName: input.actorName,
      actorRole: input.actorRole,
      action: input.action,
      success: input.success,
      details: input.details,
      createdAt: String(row.created_at || new Date().toISOString()),
    };
  }

  async listLogs(filters?: {
    shopId?: string;
    search?: string;
    fromIso?: string;
    toIso?: string;
    limit?: number;
  }): Promise<ActivityLog[]> {
    let q = this.client
      .from('activity_logs')
      .select('*, shops(name)')
      .order('created_at', { ascending: false })
      .limit(Math.min(filters?.limit ?? 200, 500));
    if (filters?.shopId) q = q.eq('shop_id', filters.shopId);
    if (filters?.fromIso) q = q.gte('created_at', filters.fromIso);
    if (filters?.toIso) q = q.lte('created_at', filters.toIso);
    const { data } = await q;
    let logs = (data ?? []).map((r) => {
      const row = r as Row;
      return {
        id: String(row.id),
        shopId: row.shop_id == null ? null : String(row.shop_id),
        shopName: (row.shops as Row | null)?.name ? String((row.shops as Row).name) : null,
        actorName: String(row.actor_name),
        actorRole: String(row.actor_role),
        action: String(row.action),
        success: Boolean(row.success),
        details: String(row.details),
        createdAt: String(row.created_at),
      };
    });
    if (filters?.search?.trim()) {
      const s = filters.search.trim().toLowerCase();
      logs = logs.filter((l) => `${l.actorName} ${l.action} ${l.details}`.toLowerCase().includes(s));
    }
    return logs;
  }

  async getMetrics(shopId?: string, dateRange?: DateRangeFilter): Promise<ShopMetrics> {
    const [shops, customers, txs, logs, expenses] = await Promise.all([
      this.listShops(false),
      this.listCustomers(),
      this.listTransactions({
        shopId,
        fromIso: dateRange?.fromIso,
        toIso: dateRange?.toIso,
        limit: 500,
      }),
      this.listLogs({
        shopId,
        fromIso: dateRange?.fromIso,
        toIso: dateRange?.toIso,
        limit: 500,
      }),
      this.listExpenses(shopId, 500, dateRange),
    ]);

    const earnTxs = txs.filter((t) => t.type === 'earn' && !t.cancelled);
    const redeemTxs = txs.filter((t) => t.type === 'redeem');
    const pointsIssued = earnTxs.reduce((acc, t) => acc + t.points, 0);
    const pointsRedeemed = redeemTxs.reduce((acc, t) => acc + Math.abs(t.points), 0);
    const rewardExpenseRupees = redeemTxs.reduce((acc, t) => acc + t.expenseRupees, 0);
    const manualExpenseRupees = expenses.reduce((acc, e) => acc + e.amountRupees, 0);
    const activePointsLiability = Math.max(0, pointsIssued - pointsRedeemed);

    const visitCounts = new Map<string, number>();
    for (const t of earnTxs) {
      visitCounts.set(t.customerId, (visitCounts.get(t.customerId) || 0) + 1);
    }

    return {
      shopsCount: shopId ? 1 : shops.length,
      customersCount: shopId ? visitCounts.size : customers.length,
      repeatCustomersCount: [...visitCounts.values()].filter((v) => v >= 2).length,
      billsCount: earnTxs.length,
      totalSalesRupees: earnTxs.reduce((acc, t) => acc + t.amountRupees, 0),
      pointsIssued,
      rewardsRedeemed: redeemTxs.length,
      pointsRedeemed,
      rewardExpenseRupees,
      manualExpenseRupees,
      totalExpenseRupees: rewardExpenseRupees + manualExpenseRupees,
      activePointsLiability,
      estimatedLiabilityRupees: Math.round(activePointsLiability * 0.5),
      blockedAttempts: logs.filter((l) => !l.success).length,
    };
  }
}
