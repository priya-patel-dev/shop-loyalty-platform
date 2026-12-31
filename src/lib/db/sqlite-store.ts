import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { hashPassword } from '@/lib/auth/password';
import { parseQuickMenuInput } from '@/lib/menu-catalog';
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

const uuid = () => crypto.randomUUID();
const nowIso = () => new Date().toISOString();
const todayDate = () => new Date().toISOString().slice(0, 10);

export class SqliteLoyaltyStore implements LoyaltyStore {
  readonly driver = 'sqlite' as const;
  private db: DatabaseSync;
  private lastAutoPurgeAt = 0;

  constructor(dbPath?: string) {
    const defaultDir = process.env.VERCEL ? '/tmp' : path.join(process.cwd(), '.data');
    const resolved = dbPath || path.join(defaultDir, 'loyalty.db');
    if (resolved !== ':memory:') {
      fs.mkdirSync(path.dirname(resolved), { recursive: true });
    }
    this.db = new DatabaseSync(resolved);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec('PRAGMA busy_timeout = 5000;');
    this.migrate();
    this.seedIfEmpty();
    this.backfillExpenseDefaults();
  }

  close(): void {
    this.db.close();
  }

  private hasColumn(table: string, col: string): boolean {
    const rows = this.db.prepare(`PRAGMA table_info(${table})`).all() as Row[];
    return rows.some((r) => String(r.name) === col);
  }

  private migrate(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS shops (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        rupees_per_point INTEGER NOT NULL DEFAULT 10 CHECK (rupees_per_point >= 1),
        points_expiry_days INTEGER CHECK (points_expiry_days IS NULL OR points_expiry_days >= 1),
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS rewards (
        id TEXT PRIMARY KEY,
        shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        points_cost INTEGER NOT NULL CHECK (points_cost >= 1),
        cost_rupees REAL NOT NULL DEFAULT 0 CHECK (cost_rupees >= 0),
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_rewards_shop ON rewards(shop_id);

      CREATE TABLE IF NOT EXISTS customers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        mobile_number TEXT NOT NULL UNIQUE,
        qr_code_id TEXT NOT NULL UNIQUE,
        consent_accepted_at TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_customers_qr ON customers(qr_code_id);

      CREATE TABLE IF NOT EXISTS staff (
        id TEXT PRIMARY KEY,
        shop_id TEXT REFERENCES shops(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('cashier', 'shop_owner', 'platform_admin')),
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_staff_shop ON staff(shop_id);

      CREATE TABLE IF NOT EXISTS wallets (
        id TEXT PRIMARY KEY,
        customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
        shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
        points_balance INTEGER NOT NULL DEFAULT 0 CHECK (points_balance >= 0),
        updated_at TEXT NOT NULL,
        UNIQUE (customer_id, shop_id)
      );

      CREATE TABLE IF NOT EXISTS transactions (
        id TEXT PRIMARY KEY,
        wallet_id TEXT NOT NULL REFERENCES wallets(id) ON DELETE RESTRICT,
        customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
        shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE RESTRICT,
        staff_id TEXT REFERENCES staff(id) ON DELETE SET NULL,
        staff_name TEXT NOT NULL DEFAULT 'System',
        type TEXT NOT NULL CHECK (type IN ('earn', 'redeem', 'cancel', 'expire')),
        bill_number TEXT,
        amount_rupees REAL NOT NULL DEFAULT 0,
        expense_rupees REAL NOT NULL DEFAULT 0,
        points INTEGER NOT NULL,
        reward_id TEXT REFERENCES rewards(id) ON DELETE SET NULL,
        reward_title TEXT,
        reference_tx_id TEXT REFERENCES transactions(id) ON DELETE RESTRICT,
        note TEXT,
        expires_at TEXT,
        remaining_points INTEGER NOT NULL DEFAULT 0,
        cancelled INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_bill_per_shop
        ON transactions(shop_id, UPPER(bill_number))
        WHERE type = 'earn' AND bill_number IS NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_tx_shop_created ON transactions(shop_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_tx_customer_created ON transactions(customer_id, created_at DESC);

      -- Allow 30-day retention cleanup while preserving ledger integrity for active records
      DROP TRIGGER IF EXISTS trg_prevent_tx_delete;

      CREATE TABLE IF NOT EXISTS cafe_expenses (
        id TEXT PRIMARY KEY,
        shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
        category TEXT NOT NULL CHECK (category IN ('rewards_promo', 'supplies', 'staff', 'utilities', 'rent', 'other')),
        title TEXT NOT NULL,
        amount_rupees REAL NOT NULL CHECK (amount_rupees > 0),
        expense_date TEXT NOT NULL,
        note TEXT,
        recorded_by_id TEXT REFERENCES staff(id) ON DELETE SET NULL,
        recorded_by_name TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_cafe_expenses_shop_date
        ON cafe_expenses(shop_id, expense_date DESC, created_at DESC);

      CREATE TABLE IF NOT EXISTS otp_codes (
        id TEXT PRIMARY KEY,
        purpose TEXT NOT NULL CHECK (purpose IN ('customer_auth', 'redeem_approval')),
        mobile_number TEXT NOT NULL,
        customer_id TEXT REFERENCES customers(id) ON DELETE CASCADE,
        shop_id TEXT REFERENCES shops(id) ON DELETE CASCADE,
        reward_id TEXT REFERENCES rewards(id) ON DELETE SET NULL,
        code_hash TEXT NOT NULL,
        dev_plain_code TEXT,
        attempts INTEGER NOT NULL DEFAULT 0,
        consumed_at TEXT,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS idempotency_keys (
        key TEXT PRIMARY KEY,
        shop_id TEXT REFERENCES shops(id) ON DELETE CASCADE,
        response_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS activity_logs (
        id TEXT PRIMARY KEY,
        shop_id TEXT REFERENCES shops(id) ON DELETE SET NULL,
        actor_name TEXT NOT NULL,
        actor_role TEXT NOT NULL,
        action TEXT NOT NULL,
        success INTEGER NOT NULL,
        details TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_logs_shop_created ON activity_logs(shop_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS menu_items (
        id TEXT PRIMARY KEY,
        shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'Signature Specials',
        description TEXT NOT NULL DEFAULT '',
        price_rupees REAL NOT NULL DEFAULT 120 CHECK (price_rupees >= 0),
        image_url TEXT NOT NULL,
        dietary TEXT NOT NULL DEFAULT 'veg' CHECK (dietary IN ('veg', 'non_veg', 'egg')),
        badge TEXT,
        available INTEGER NOT NULL DEFAULT 1,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_menu_items_shop_order
        ON menu_items(shop_id, sort_order ASC, created_at ASC);

      CREATE TABLE IF NOT EXISTS menu_orders (
        id TEXT PRIMARY KEY,
        order_code TEXT NOT NULL UNIQUE,
        shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
        customer_name TEXT NOT NULL,
        table_number TEXT NOT NULL,
        mobile_number TEXT,
        note TEXT,
        items_json TEXT NOT NULL,
        total_rupees REAL NOT NULL CHECK (total_rupees >= 0),
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'preparing', 'ready', 'served', 'cancelled')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_menu_orders_shop_created
        ON menu_orders(shop_id, created_at DESC);
    `);

    // Upgrade existing DBs seamlessly
    if (!this.hasColumn('rewards', 'cost_rupees')) {
      this.db.exec('ALTER TABLE rewards ADD COLUMN cost_rupees REAL NOT NULL DEFAULT 0;');
    }
    if (!this.hasColumn('transactions', 'expense_rupees')) {
      this.db.exec('ALTER TABLE transactions ADD COLUMN expense_rupees REAL NOT NULL DEFAULT 0;');
    }
  }

  private backfillExpenseDefaults(): void {
    // Ensure seeded rewards have realistic rupee costs if upgraded from v1
    const defaults: Array<[string, number]> = [
      ['Free Masala Chai', 25],
      ['Chai + Samosa Combo', 55],
      ['₹50 Grocery Discount', 50],
      ['₹150 Basket Discount', 150],
      ['Free Hair Wash', 120],
      ['₹100 Book Voucher', 100],
      ['Free 250g Sweet Box', 90],
    ];
    const stmt = this.db.prepare(
      'UPDATE rewards SET cost_rupees = ? WHERE title = ? AND cost_rupees = 0'
    );
    for (const [title, cost] of defaults) {
      stmt.run(cost, title);
    }

    // Seed sample cafe expenses if table is completely empty
    const expCount = Number(
      (this.db.prepare('SELECT COUNT(*) AS c FROM cafe_expenses').get() as Row).c
    );
    if (expCount === 0) {
      const ts = nowIso();
      const d = todayDate();
      const hasChai = this.db.prepare("SELECT id FROM shops WHERE id = 'shop-chai'").get();
      if (hasChai) {
        const ins = this.db.prepare(
          `INSERT INTO cafe_expenses (
            id, shop_id, category, title, amount_rupees, expense_date, note, recorded_by_id, recorded_by_name, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        ins.run(
          uuid(),
          'shop-chai',
          'supplies',
          'Milk, Assam Tea Leaves & Ginger Stock',
          1450,
          d,
          'Daily counter supplies',
          'owner-chai',
          'Chai Corner Owner',
          ts
        );
        ins.run(
          uuid(),
          'shop-chai',
          'rewards_promo',
          'QR Standees & Table Tents Printing',
          600,
          d,
          'Loyalty launch signage',
          'owner-chai',
          'Chai Corner Owner',
          ts
        );
        ins.run(
          uuid(),
          'shop-fresh',
          'rewards_promo',
          'Checkout Loyalty Posters',
          500,
          d,
          'Counter signage',
          'owner-fresh',
          'Fresh Mart Owner',
          ts
        );
      }
    }

    // Seed dummy 3D menus for all seeded cafes that don't have menu items yet
    const sampleMenusByShop: Array<{ shopId: string; raw: string }> = [
      {
        shopId: 'shop-chai',
        raw: 'Signature Masala Chai 45, Punjabi Samosa Duo 65, Classic Cold Coffee 155, Butter Croissant 140, Paneer Tikka Sandwich 175, Sizzling Chocolate Brownie 185',
      },
      {
        shopId: 'shop-sweet',
        raw: 'Baked Cheesecake Slice 215, Belgian Waffle 185, Chocolate Brownie 175, Gulab Jamun Sundae 145, Oreo Thick Shake 195, Hot Chocolate 180',
      },
      {
        shopId: 'shop-fresh',
        raw: 'Fresh Harvest Salad Bowl 210, Avocado Toast 210, Strawberry Smoothie 185, Peach Iced Tea 130, Margherita Pizza 285, Mint Mojito Cooler 145',
      },
      {
        shopId: 'shop-book',
        raw: 'Artisan Cappuccino 150, Matcha Latte 190, Butter Croissant 140, Garlic Bread 155, Blueberry Muffin 125, Hazelnut Latte 170',
      },
      {
        shopId: 'shop-style',
        raw: 'Iced Lemon Tea 130, Classic Cold Coffee 165, Mint Lime Cooler 145, Hot Espresso 130, Cookie Duo 125',
      },
    ];

    const insMenu = this.db.prepare(
      `INSERT INTO menu_items (
        id, shop_id, name, category, description, price_rupees, image_url, dietary, badge, available, sort_order, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
    );
    const ts = nowIso();
    for (const plan of sampleMenusByShop) {
      const shopExists = this.db
        .prepare('SELECT id FROM shops WHERE id = ?')
        .get(plan.shopId);
      if (!shopExists) continue;
      const existingCount = Number(
        (
          this.db
            .prepare('SELECT COUNT(*) AS c FROM menu_items WHERE shop_id = ?')
            .get(plan.shopId) as Row
        ).c
      );
      if (existingCount > 0) continue;
      const seedDrafts = parseQuickMenuInput(plan.raw);
      seedDrafts.forEach((d, idx) => {
        insMenu.run(
          uuid(),
          plan.shopId,
          d.name,
          d.category,
          d.description,
          d.priceRupees,
          d.imageUrl,
          d.dietary,
          d.badge,
          idx + 1,
          ts
        );
      });
    }
  }

  private seedIfEmpty(): void {
    const countRow = this.db.prepare('SELECT COUNT(*) AS c FROM shops').get() as Row;
    if (Number(countRow.c) > 0) return;

    const isProd = process.env.NODE_ENV === 'production';
    const allowDemoSeed = !isProd || process.env.ALLOW_DEMO_SEED === 'true';
    const bootstrapAdminPassword = process.env.ADMIN_BOOTSTRAP_PASSWORD?.trim();

    if (!allowDemoSeed) {
      if (bootstrapAdminPassword && bootstrapAdminPassword.length >= 10) {
        const ts = nowIso();
        const adminEmail = (process.env.ADMIN_BOOTSTRAP_EMAIL || 'admin@loyalty.local').trim().toLowerCase();
        this.db
          .prepare(
            'INSERT OR IGNORE INTO staff (id, shop_id, name, email, password_hash, role, active, created_at) VALUES (?, NULL, ?, ?, ?, ?, 1, ?)'
          )
          .run('staff-admin', 'Platform Admin', adminEmail, hashPassword(bootstrapAdminPassword), 'platform_admin', ts);
      }
      return;
    }

    const ts = nowIso();
    const demoPassHash = hashPassword('password123');

    this.withTransaction(() => {
      const shopDefs = [
        {
          id: 'shop-chai',
          slug: 'chai',
          name: 'Chai Corner',
          per: 10,
          expiry: 180,
          rewards: [
            { title: 'Free Masala Chai', desc: 'One freshly brewed masala chai on the house', cost: 50, rupees: 25 },
            { title: 'Chai + Samosa Combo', desc: 'Masala chai paired with two hot samosas', cost: 90, rupees: 55 },
          ],
        },
        {
          id: 'shop-fresh',
          slug: 'fresh',
          name: 'Fresh Mart',
          per: 20,
          expiry: 365,
          rewards: [
            { title: '₹50 Grocery Discount', desc: 'Instant ₹50 discount on any grocery bill', cost: 100, rupees: 50 },
            { title: '₹150 Basket Discount', desc: 'Instant ₹150 off on bills above ₹500', cost: 250, rupees: 150 },
          ],
        },
        {
          id: 'shop-style',
          slug: 'style',
          name: 'Style Salon',
          per: 10,
          expiry: 180,
          rewards: [
            { title: 'Free Hair Wash', desc: 'Complimentary relaxing hair wash & blow-dry', cost: 150, rupees: 120 },
          ],
        },
        {
          id: 'shop-book',
          slug: 'book',
          name: 'Book Nook',
          per: 10,
          expiry: 365,
          rewards: [
            { title: '₹100 Book Voucher', desc: '₹100 off any paperback or hardcover book', cost: 100, rupees: 100 },
          ],
        },
        {
          id: 'shop-sweet',
          slug: 'sweet',
          name: 'Sweet House',
          per: 15,
          expiry: 180,
          rewards: [
            { title: 'Free 250g Sweet Box', desc: 'Assorted festive mithai box (250g)', cost: 80, rupees: 90 },
          ],
        },
      ];

      const insertShop = this.db.prepare(
        'INSERT INTO shops (id, name, rupees_per_point, points_expiry_days, active, created_at) VALUES (?, ?, ?, ?, 1, ?)'
      );
      const insertReward = this.db.prepare(
        'INSERT INTO rewards (id, shop_id, title, description, points_cost, cost_rupees, active, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)'
      );
      const insertStaff = this.db.prepare(
        'INSERT INTO staff (id, shop_id, name, email, password_hash, role, active, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)'
      );

      insertStaff.run(
        'staff-admin',
        null,
        'Platform Admin',
        'admin@loyalty.local',
        demoPassHash,
        'platform_admin',
        ts
      );

      for (const s of shopDefs) {
        insertShop.run(s.id, s.name, s.per, s.expiry, ts);
        for (const r of s.rewards) {
          insertReward.run(uuid(), s.id, r.title, r.desc, r.cost, r.rupees, ts);
        }
        insertStaff.run(
          `owner-${s.slug}`,
          s.id,
          `${s.name} Owner`,
          `owner.${s.slug}@loyalty.local`,
          demoPassHash,
          'shop_owner',
          ts
        );
        insertStaff.run(
          `cashier-${s.slug}`,
          s.id,
          `${s.name} Cashier`,
          `cashier.${s.slug}@loyalty.local`,
          demoPassHash,
          'cashier',
          ts
        );
      }

      const insertCustomer = this.db.prepare(
        'INSERT INTO customers (id, name, mobile_number, qr_code_id, consent_accepted_at, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      );
      insertCustomer.run('cust-asha', 'Asha Patel', '9000000001', 'LP-ASHA01', ts, ts);
      insertCustomer.run('cust-ravi', 'Ravi Sharma', '9000000002', 'LP-RAVI02', ts, ts);

      const seedEarns = [
        { custId: 'cust-asha', shopId: 'shop-chai', staffId: 'cashier-chai', staffName: 'Chai Corner Cashier', bill: 'CC-101', amt: 500, per: 10, expiry: 180 },
        { custId: 'cust-asha', shopId: 'shop-fresh', staffId: 'cashier-fresh', staffName: 'Fresh Mart Cashier', bill: 'FM-201', amt: 400, per: 20, expiry: 365 },
        { custId: 'cust-asha', shopId: 'shop-style', staffId: 'cashier-style', staffName: 'Style Salon Cashier', bill: 'SS-301', amt: 1000, per: 10, expiry: 180 },
        { custId: 'cust-ravi', shopId: 'shop-chai', staffId: 'cashier-chai', staffName: 'Chai Corner Cashier', bill: 'CC-102', amt: 220, per: 10, expiry: 180 },
      ];

      for (const e of seedEarns) {
        const pts = Math.floor(e.amt / e.per);
        const walletId = uuid();
        const expiresAt = new Date(Date.now() + e.expiry * 86400 * 1000).toISOString();
        this.db
          .prepare('INSERT INTO wallets (id, customer_id, shop_id, points_balance, updated_at) VALUES (?, ?, ?, ?, ?)')
          .run(walletId, e.custId, e.shopId, pts, ts);
        this.db
          .prepare(
            `INSERT INTO transactions (
              id, wallet_id, customer_id, shop_id, staff_id, staff_name,
              type, bill_number, amount_rupees, expense_rupees, points, expires_at, remaining_points, cancelled, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, 'earn', ?, ?, 0, ?, ?, ?, 0, ?)`
          )
          .run(uuid(), walletId, e.custId, e.shopId, e.staffId, e.staffName, e.bill, e.amt, pts, expiresAt, pts, ts);
        this.db
          .prepare(
            `INSERT INTO activity_logs (id, shop_id, actor_name, actor_role, action, success, details, created_at)
             VALUES (?, ?, ?, 'cashier', 'earn_points', 1, ?, ?)`
          )
          .run(uuid(), e.shopId, e.staffName, `Seeded +${pts} pts for bill ${e.bill} (₹${e.amt})`, ts);
      }
    });
  }

  private withTransaction<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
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
    return {
      id: String(r.id),
      shopId: String(r.shop_id),
      shopName: r.shop_name ? String(r.shop_name) : undefined,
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
    return {
      id: String(r.id),
      shopId: r.shop_id == null ? null : String(r.shop_id),
      shopName: r.shop_name == null ? null : String(r.shop_name),
      name: String(r.name),
      email: String(r.email),
      role: r.role as StaffRole,
      active: Boolean(r.active),
      createdAt: String(r.created_at),
    };
  }

  private mapTransaction(r: Row): Transaction {
    return {
      id: String(r.id),
      walletId: String(r.wallet_id),
      customerId: String(r.customer_id),
      customerName: r.customer_name ? String(r.customer_name) : undefined,
      customerQrCodeId: r.customer_qr_code_id ? String(r.customer_qr_code_id) : undefined,
      shopId: String(r.shop_id),
      shopName: r.shop_name ? String(r.shop_name) : undefined,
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

  private mapLog(r: Row): ActivityLog {
    return {
      id: String(r.id),
      shopId: r.shop_id == null ? null : String(r.shop_id),
      shopName: r.shop_name == null ? null : String(r.shop_name),
      actorName: String(r.actor_name),
      actorRole: String(r.actor_role),
      action: String(r.action),
      success: Boolean(r.success),
      details: String(r.details),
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

  // ---------------- SHOPS & REWARDS ----------------

  async listShops(includeInactive = false): Promise<Shop[]> {
    const sql = includeInactive
      ? 'SELECT * FROM shops ORDER BY created_at ASC'
      : 'SELECT * FROM shops WHERE active = 1 ORDER BY created_at ASC';
    return (this.db.prepare(sql).all() as Row[]).map((r) => this.mapShop(r));
  }

  async getShopById(shopId: string): Promise<Shop | null> {
    const row = this.db.prepare('SELECT * FROM shops WHERE id = ?').get(shopId) as Row | undefined;
    return row ? this.mapShop(row) : null;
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
    const ts = nowIso();
    const shopId = uuid();
    const rewardId = uuid();

    return this.withTransaction(() => {
      try {
        this.db
          .prepare(
            'INSERT INTO shops (id, name, rupees_per_point, points_expiry_days, active, created_at) VALUES (?, ?, ?, ?, 1, ?)'
          )
          .run(shopId, input.name, input.rupeesPerPoint, input.pointsExpiryDays, ts);
      } catch {
        throw new DomainError('DUPLICATE_SHOP', `A cafe named "${input.name}" already exists.`, 409);
      }

      this.db
        .prepare(
          'INSERT INTO rewards (id, shop_id, title, description, points_cost, cost_rupees, active, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)'
        )
        .run(
          rewardId,
          shopId,
          input.defaultRewardTitle,
          '',
          input.defaultRewardPointsCost,
          input.defaultRewardCostRupees ?? 50,
          ts
        );

      let ownerMember: StaffMember | undefined;
      if (input.owner) {
        const ownerId = uuid();
        try {
          this.db
            .prepare(
              'INSERT INTO staff (id, shop_id, name, email, password_hash, role, active, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)'
            )
            .run(
              ownerId,
              shopId,
              input.owner.name,
              input.owner.email.toLowerCase(),
              input.owner.passwordHash,
              'shop_owner',
              ts
            );
        } catch {
          throw new DomainError(
            'DUPLICATE_EMAIL',
            `Staff email "${input.owner.email}" is already registered.`,
            409
          );
        }
        ownerMember = {
          id: ownerId,
          shopId,
          shopName: input.name,
          name: input.owner.name,
          email: input.owner.email.toLowerCase(),
          role: 'shop_owner',
          active: true,
          createdAt: ts,
        };
      }

      const shop = this.mapShop(this.db.prepare('SELECT * FROM shops WHERE id = ?').get(shopId) as Row);
      const reward = this.mapReward(this.db.prepare('SELECT * FROM rewards WHERE id = ?').get(rewardId) as Row);
      return { shop, reward, owner: ownerMember };
    });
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
    const existing = await this.getShopById(shopId);
    if (!existing) throw new DomainError('SHOP_NOT_FOUND', 'Shop not found.', 404);

    const nextName = patch.name ?? existing.name;
    const nextPer = patch.rupeesPerPoint ?? existing.rupeesPerPoint;
    const nextExpiry =
      patch.pointsExpiryDays === undefined ? existing.pointsExpiryDays : patch.pointsExpiryDays;
    const nextActive = patch.active === undefined ? existing.active : patch.active;

    try {
      this.db
        .prepare(
          'UPDATE shops SET name = ?, rupees_per_point = ?, points_expiry_days = ?, active = ? WHERE id = ?'
        )
        .run(nextName, nextPer, nextExpiry, nextActive ? 1 : 0, shopId);
    } catch {
      throw new DomainError('DUPLICATE_SHOP', `Another shop already uses "${nextName}".`, 409);
    }

    return (await this.getShopById(shopId))!;
  }

  async listRewards(shopId: string, includeInactive = false): Promise<Reward[]> {
    const sql = includeInactive
      ? 'SELECT * FROM rewards WHERE shop_id = ? ORDER BY points_cost ASC, created_at ASC'
      : 'SELECT * FROM rewards WHERE shop_id = ? AND active = 1 ORDER BY points_cost ASC, created_at ASC';
    return (this.db.prepare(sql).all(shopId) as Row[]).map((r) => this.mapReward(r));
  }

  async getRewardById(rewardId: string): Promise<Reward | null> {
    const row = this.db.prepare('SELECT * FROM rewards WHERE id = ?').get(rewardId) as Row | undefined;
    return row ? this.mapReward(row) : null;
  }

  async createReward(input: {
    shopId: string;
    title: string;
    description: string;
    pointsCost: number;
    costRupees?: number;
  }): Promise<Reward> {
    const id = uuid();
    const ts = nowIso();
    this.db
      .prepare(
        'INSERT INTO rewards (id, shop_id, title, description, points_cost, cost_rupees, active, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)'
      )
      .run(id, input.shopId, input.title, input.description, input.pointsCost, input.costRupees ?? 0, ts);
    return (await this.getRewardById(id))!;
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
      throw new DomainError('FORBIDDEN_SHOP', 'You cannot modify rewards belonging to another shop.', 403);
    }
    this.db
      .prepare(
        'UPDATE rewards SET title = ?, description = ?, points_cost = ?, cost_rupees = ?, active = ? WHERE id = ?'
      )
      .run(
        patch.title ?? existing.title,
        patch.description ?? existing.description,
        patch.pointsCost ?? existing.pointsCost,
        patch.costRupees ?? existing.costRupees,
        (patch.active ?? existing.active) ? 1 : 0,
        rewardId
      );
    return (await this.getRewardById(rewardId))!;
  }

  // ---------------- CAFE EXPENSES ----------------

  async listExpenses(
    shopId?: string,
    limit = 200,
    dateRange?: DateRangeFilter
  ): Promise<CafeExpense[]> {
    const safeLimit = Math.min(limit, 500);
    const clauses: string[] = [];
    const params: Array<string | number> = [];

    if (shopId) {
      clauses.push('e.shop_id = ?');
      params.push(shopId);
    }
    if (dateRange?.fromDate) {
      clauses.push('e.expense_date >= ?');
      params.push(dateRange.fromDate);
    }
    if (dateRange?.toDate) {
      clauses.push('e.expense_date <= ?');
      params.push(dateRange.toDate);
    }

    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    params.push(safeLimit);

    const rows = this.db
      .prepare(
        `SELECT e.*, s.name AS shop_name
         FROM cafe_expenses e
         JOIN shops s ON s.id = e.shop_id
         ${where}
         ORDER BY e.expense_date DESC, e.created_at DESC
         LIMIT ?`
      )
      .all(...params) as Row[];
    return rows.map((r) => this.mapExpense(r));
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
    const shop = await this.getShopById(input.shopId);
    if (!shop) throw new DomainError('SHOP_NOT_FOUND', 'Shop not found.', 404);

    const id = uuid();
    const ts = nowIso();
    const expenseDate = input.expenseDate || todayDate();

    this.db
      .prepare(
        `INSERT INTO cafe_expenses (
          id, shop_id, category, title, amount_rupees, expense_date, note, recorded_by_id, recorded_by_name, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.shopId,
        input.category,
        input.title,
        input.amountRupees,
        expenseDate,
        input.note ?? null,
        input.recordedById,
        input.recordedByName,
        ts
      );

    const row = this.db
      .prepare(
        `SELECT e.*, s.name AS shop_name
         FROM cafe_expenses e JOIN shops s ON s.id = e.shop_id
         WHERE e.id = ?`
      )
      .get(id) as Row;
    return this.mapExpense(row);
  }

  async deleteExpense(expenseId: string, expectedShopId: string | null): Promise<void> {
    const row = this.db
      .prepare('SELECT id, shop_id FROM cafe_expenses WHERE id = ?')
      .get(expenseId) as Row | undefined;
    if (!row) throw new DomainError('EXPENSE_NOT_FOUND', 'Expense entry not found.', 404);
    if (expectedShopId !== null && String(row.shop_id) !== expectedShopId) {
      throw new DomainError('FORBIDDEN_SHOP', 'You cannot delete expenses from another cafe.', 403);
    }
    this.db.prepare('DELETE FROM cafe_expenses WHERE id = ?').run(expenseId);
  }

  // ---------------- DIGITAL CAFE MENU ----------------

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
    const sql = onlyAvailable
      ? 'SELECT * FROM menu_items WHERE shop_id = ? AND available = 1 ORDER BY sort_order ASC, created_at ASC'
      : 'SELECT * FROM menu_items WHERE shop_id = ? ORDER BY sort_order ASC, created_at ASC';
    return (this.db.prepare(sql).all(shopId) as Row[]).map((r) => this.mapMenuItem(r));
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
    const id = uuid();
    const ts = nowIso();
    const maxRow = this.db
      .prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM menu_items WHERE shop_id = ?')
      .get(input.shopId) as Row;
    const nextOrder = Number(maxRow.m || 0) + 1;

    this.db
      .prepare(
        `INSERT INTO menu_items (
          id, shop_id, name, category, description, price_rupees, image_url, dietary, badge, available, sort_order, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
      )
      .run(
        id,
        input.shopId,
        input.name,
        input.category,
        input.description,
        input.priceRupees,
        input.imageUrl,
        input.dietary,
        input.badge ?? null,
        nextOrder,
        ts
      );

    const row = this.db.prepare('SELECT * FROM menu_items WHERE id = ?').get(id) as Row;
    return this.mapMenuItem(row);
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
    const ts = nowIso();
    return this.withTransaction(() => {
      if (replaceExisting) {
        this.db.prepare('DELETE FROM menu_items WHERE shop_id = ?').run(shopId);
      }
      const maxRow = this.db
        .prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM menu_items WHERE shop_id = ?')
        .get(shopId) as Row;
      let order = Number(maxRow.m || 0);

      const ins = this.db.prepare(
        `INSERT INTO menu_items (
          id, shop_id, name, category, description, price_rupees, image_url, dietary, badge, available, sort_order, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
      );

      for (const item of items) {
        order += 1;
        ins.run(
          uuid(),
          shopId,
          item.name,
          item.category,
          item.description,
          item.priceRupees,
          item.imageUrl,
          item.dietary,
          item.badge ?? null,
          order,
          ts
        );
      }

      return (
        this.db
          .prepare('SELECT * FROM menu_items WHERE shop_id = ? ORDER BY sort_order ASC, created_at ASC')
          .all(shopId) as Row[]
      ).map((r) => this.mapMenuItem(r));
    });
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
    const row = this.db.prepare('SELECT * FROM menu_items WHERE id = ?').get(itemId) as Row | undefined;
    if (!row) throw new DomainError('MENU_ITEM_NOT_FOUND', 'Menu item not found.', 404);
    const existing = this.mapMenuItem(row);
    if (expectedShopId !== null && existing.shopId !== expectedShopId) {
      throw new DomainError('FORBIDDEN_SHOP', 'You cannot modify menu items from another cafe.', 403);
    }

    this.db
      .prepare(
        `UPDATE menu_items
         SET name = ?, category = ?, description = ?, price_rupees = ?, image_url = ?, dietary = ?, badge = ?, available = ?
         WHERE id = ?`
      )
      .run(
        patch.name ?? existing.name,
        patch.category ?? existing.category,
        patch.description ?? existing.description,
        patch.priceRupees ?? existing.priceRupees,
        patch.imageUrl ?? existing.imageUrl,
        patch.dietary ?? existing.dietary,
        patch.badge === undefined ? existing.badge : patch.badge,
        (patch.available ?? existing.available) ? 1 : 0,
        itemId
      );

    const updated = this.db.prepare('SELECT * FROM menu_items WHERE id = ?').get(itemId) as Row;
    return this.mapMenuItem(updated);
  }

  async deleteMenuItem(itemId: string, expectedShopId: string | null): Promise<void> {
    const row = this.db
      .prepare('SELECT id, shop_id FROM menu_items WHERE id = ?')
      .get(itemId) as Row | undefined;
    if (!row) throw new DomainError('MENU_ITEM_NOT_FOUND', 'Menu item not found.', 404);
    if (expectedShopId !== null && String(row.shop_id) !== expectedShopId) {
      throw new DomainError('FORBIDDEN_SHOP', 'You cannot delete menu items from another cafe.', 403);
    }
    this.db.prepare('DELETE FROM menu_items WHERE id = ?').run(itemId);
  }

  // ---------------- DIGITAL MENU GUEST ORDERS ----------------

  private mapMenuOrder(r: Row): MenuOrder {
    let items: MenuOrderItem[] = [];
    try {
      items = JSON.parse(String(r.items_json || '[]')) as MenuOrderItem[];
    } catch {
      items = [];
    }
    return {
      id: String(r.id),
      orderCode: String(r.order_code),
      shopId: String(r.shop_id),
      shopName: r.shop_name ? String(r.shop_name) : undefined,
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
    const id = uuid();
    const ts = nowIso();
    this.db
      .prepare(
        `INSERT INTO menu_orders (
          id, order_code, shop_id, customer_name, table_number, mobile_number, note, items_json, total_rupees, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`
      )
      .run(
        id,
        input.orderCode,
        input.shopId,
        input.customerName,
        input.tableNumber,
        input.mobileNumber ?? null,
        input.note ?? null,
        JSON.stringify(input.items),
        input.totalRupees,
        ts,
        ts
      );

    const row = this.db
      .prepare(
        `SELECT o.*, s.name AS shop_name
         FROM menu_orders o JOIN shops s ON s.id = o.shop_id
         WHERE o.id = ?`
      )
      .get(id) as Row;
    return this.mapMenuOrder(row);
  }

  async listMenuOrders(shopId: string, limit = 100): Promise<MenuOrder[]> {
    const safeLimit = Math.min(limit, 250);
    const rows = this.db
      .prepare(
        `SELECT o.*, s.name AS shop_name
         FROM menu_orders o JOIN shops s ON s.id = o.shop_id
         WHERE o.shop_id = ?
         ORDER BY o.created_at DESC
         LIMIT ?`
      )
      .all(shopId, safeLimit) as Row[];
    return rows.map((r) => this.mapMenuOrder(r));
  }

  async getMenuOrderById(orderId: string, shopId?: string): Promise<MenuOrder | null> {
    const row = (
      shopId
        ? this.db
            .prepare(
              `SELECT o.*, s.name AS shop_name
               FROM menu_orders o JOIN shops s ON s.id = o.shop_id
               WHERE o.id = ? AND o.shop_id = ?`
            )
            .get(orderId, shopId)
        : this.db
            .prepare(
              `SELECT o.*, s.name AS shop_name
               FROM menu_orders o JOIN shops s ON s.id = o.shop_id
               WHERE o.id = ?`
            )
            .get(orderId)
    ) as Row | undefined;
    return row ? this.mapMenuOrder(row) : null;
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
    const ts = nowIso();
    this.db
      .prepare('UPDATE menu_orders SET status = ?, updated_at = ? WHERE id = ?')
      .run(status, ts, orderId);
    return (await this.getMenuOrderById(orderId))!;
  }

  // ---------------- CUSTOMERS & WALLETS ----------------

  async listCustomers(): Promise<Customer[]> {
    return (this.db.prepare('SELECT * FROM customers ORDER BY created_at DESC').all() as Row[]).map((r) =>
      this.mapCustomer(r)
    );
  }

  async getCustomerById(customerId: string): Promise<Customer | null> {
    const row = this.db.prepare('SELECT * FROM customers WHERE id = ?').get(customerId) as Row | undefined;
    return row ? this.mapCustomer(row) : null;
  }

  async getCustomerByMobile(mobileNumber: string): Promise<Customer | null> {
    const row = this.db
      .prepare('SELECT * FROM customers WHERE mobile_number = ?')
      .get(mobileNumber.trim()) as Row | undefined;
    return row ? this.mapCustomer(row) : null;
  }

  async findCustomerByQrOrMobile(query: string): Promise<Customer | null> {
    const cleaned = query.trim();
    const row = this.db
      .prepare('SELECT * FROM customers WHERE UPPER(qr_code_id) = UPPER(?) OR mobile_number = ?')
      .get(cleaned, cleaned) as Row | undefined;
    return row ? this.mapCustomer(row) : null;
  }

  async createCustomer(input: {
    name: string;
    mobileNumber: string;
    qrCodeId: string;
  }): Promise<Customer> {
    const id = uuid();
    const ts = nowIso();
    try {
      this.db
        .prepare(
          'INSERT INTO customers (id, name, mobile_number, qr_code_id, consent_accepted_at, created_at) VALUES (?, ?, ?, ?, ?, ?)'
        )
        .run(id, input.name, input.mobileNumber, input.qrCodeId, ts, ts);
    } catch {
      throw new DomainError('DUPLICATE_MOBILE', 'This mobile number is already registered.', 409);
    }
    return (await this.getCustomerById(id))!;
  }

  async getWalletBalance(customerId: string, shopId: string): Promise<number> {
    const row = this.db
      .prepare('SELECT points_balance FROM wallets WHERE customer_id = ? AND shop_id = ?')
      .get(customerId, shopId) as Row | undefined;
    return row ? Number(row.points_balance) : 0;
  }

  async getCustomerWalletSummaries(customerId: string): Promise<ShopWalletSummary[]> {
    const shops = await this.listShops(false);
    const soonIso = new Date(Date.now() + 30 * 86400 * 1000).toISOString();
    const currentIso = nowIso();

    const summaries: ShopWalletSummary[] = [];
    for (const shop of shops) {
      const pointsBalance = await this.getWalletBalance(customerId, shop.id);
      const rewards = await this.listRewards(shop.id, false);
      const expRow = this.db
        .prepare(
          `SELECT COALESCE(SUM(remaining_points), 0) AS pts
           FROM transactions
           WHERE customer_id = ? AND shop_id = ? AND type = 'earn'
             AND cancelled = 0 AND remaining_points > 0
             AND expires_at IS NOT NULL AND expires_at > ? AND expires_at <= ?`
        )
        .get(customerId, shop.id, currentIso, soonIso) as Row;

      summaries.push({
        shop,
        pointsBalance,
        rewards,
        expiringSoonPoints: Number(expRow.pts || 0),
      });
    }
    return summaries;
  }

  async listShopCustomers(shopId: string): Promise<ShopCustomerSummary[]> {
    const rows = this.db
      .prepare(
        `SELECT
           c.id AS customer_id,
           c.name,
           c.qr_code_id,
           c.mobile_number,
           w.points_balance,
           COALESCE(SUM(CASE WHEN t.type = 'earn' AND t.cancelled = 0 THEN 1 ELSE 0 END), 0) AS visits_count,
           COALESCE(SUM(CASE WHEN t.type = 'earn' AND t.cancelled = 0 THEN t.amount_rupees ELSE 0 END), 0) AS total_spend,
           MAX(t.created_at) AS last_visit_at
         FROM wallets w
         JOIN customers c ON c.id = w.customer_id
         LEFT JOIN transactions t ON t.wallet_id = w.id
         WHERE w.shop_id = ?
         GROUP BY c.id, w.points_balance
         ORDER BY total_spend DESC, w.points_balance DESC`
      )
      .all(shopId) as Row[];

    return rows.map((r) => ({
      customerId: String(r.customer_id),
      name: String(r.name),
      qrCodeId: String(r.qr_code_id),
      maskedMobile: `******${String(r.mobile_number).slice(-4)}`,
      pointsBalance: Number(r.points_balance),
      visitsCount: Number(r.visits_count),
      totalSpendRupees: Number(r.total_spend),
      lastVisitAt: r.last_visit_at ? String(r.last_visit_at) : null,
    }));
  }

  // ---------------- STAFF ----------------

  async getStaffByEmail(email: string): Promise<StaffWithHash | null> {
    const row = this.db
      .prepare(
        `SELECT s.*, sh.name AS shop_name
         FROM staff s
         LEFT JOIN shops sh ON sh.id = s.shop_id
         WHERE LOWER(s.email) = LOWER(?)`
      )
      .get(email.trim()) as Row | undefined;
    if (!row) return null;
    return {
      ...this.mapStaff(row),
      passwordHash: String(row.password_hash),
    };
  }

  async getStaffById(staffId: string): Promise<StaffMember | null> {
    const row = this.db
      .prepare(
        `SELECT s.*, sh.name AS shop_name
         FROM staff s
         LEFT JOIN shops sh ON sh.id = s.shop_id
         WHERE s.id = ?`
      )
      .get(staffId) as Row | undefined;
    return row ? this.mapStaff(row) : null;
  }

  async listStaff(shopId?: string): Promise<StaffMember[]> {
    const rows = shopId
      ? (this.db
          .prepare(
            `SELECT s.*, sh.name AS shop_name
             FROM staff s
             LEFT JOIN shops sh ON sh.id = s.shop_id
             WHERE s.shop_id = ?
             ORDER BY s.role DESC, s.created_at ASC`
          )
          .all(shopId) as Row[])
      : (this.db
          .prepare(
            `SELECT s.*, sh.name AS shop_name
             FROM staff s
             LEFT JOIN shops sh ON sh.id = s.shop_id
             ORDER BY s.created_at ASC`
          )
          .all() as Row[]);
    return rows.map((r) => this.mapStaff(r));
  }

  async createStaff(input: {
    shopId: string | null;
    name: string;
    email: string;
    passwordHash: string;
    role: StaffRole;
  }): Promise<StaffMember> {
    if (input.role !== 'platform_admin' && !input.shopId) {
      throw new DomainError('SHOP_REQUIRED', 'Cashiers and shop owners must belong to a shop.', 400);
    }
    const id = uuid();
    const ts = nowIso();
    try {
      this.db
        .prepare(
          'INSERT INTO staff (id, shop_id, name, email, password_hash, role, active, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)'
        )
        .run(id, input.shopId, input.name, input.email.toLowerCase(), input.passwordHash, input.role, ts);
    } catch {
      throw new DomainError('DUPLICATE_EMAIL', `Email "${input.email}" is already in use.`, 409);
    }
    return (await this.getStaffById(id))!;
  }

  async updateStaff(
    staffId: string,
    expectedShopId: string | null,
    patch: { name?: string; active?: boolean; passwordHash?: string }
  ): Promise<StaffMember> {
    const existing = await this.getStaffById(staffId);
    if (!existing) throw new DomainError('STAFF_NOT_FOUND', 'Staff member not found.', 404);
    if (expectedShopId !== null && existing.shopId !== expectedShopId) {
      throw new DomainError('FORBIDDEN_SHOP', 'You cannot modify staff from another shop.', 403);
    }
    if (expectedShopId !== null && existing.role !== 'cashier') {
      throw new DomainError('FORBIDDEN_ROLE', 'Shop owners can only manage cashier accounts.', 403);
    }

    if (patch.passwordHash) {
      this.db
        .prepare('UPDATE staff SET name = ?, active = ?, password_hash = ? WHERE id = ?')
        .run(
          patch.name ?? existing.name,
          (patch.active ?? existing.active) ? 1 : 0,
          patch.passwordHash,
          staffId
        );
    } else {
      this.db
        .prepare('UPDATE staff SET name = ?, active = ? WHERE id = ?')
        .run(patch.name ?? existing.name, (patch.active ?? existing.active) ? 1 : 0, staffId);
    }
    return (await this.getStaffById(staffId))!;
  }

  async listCashierPerformance(
    shopId: string,
    dateRange?: DateRangeFilter
  ): Promise<CashierPerformanceSummary[]> {
    const joinFilters = ['t.staff_id = s.id', 't.shop_id = ?'];
    const params: Array<string> = [shopId];
    if (dateRange?.fromIso) {
      joinFilters.push('t.created_at >= ?');
      params.push(dateRange.fromIso);
    }
    if (dateRange?.toIso) {
      joinFilters.push('t.created_at <= ?');
      params.push(dateRange.toIso);
    }
    params.push(shopId);

    const rows = this.db
      .prepare(
        `SELECT
           s.id AS staff_id,
           s.name AS staff_name,
           s.email,
           s.active,
           COALESCE(SUM(CASE WHEN t.type = 'earn' AND t.cancelled = 0 THEN 1 ELSE 0 END), 0) AS bills_count,
           COALESCE(SUM(CASE WHEN t.type = 'earn' AND t.cancelled = 0 THEN t.amount_rupees ELSE 0 END), 0) AS sales_rupees,
           COALESCE(SUM(CASE WHEN t.type = 'earn' AND t.cancelled = 0 THEN t.points ELSE 0 END), 0) AS points_issued,
           COALESCE(SUM(CASE WHEN t.type = 'redeem' THEN 1 ELSE 0 END), 0) AS redemptions_count,
           COALESCE(SUM(CASE WHEN t.type = 'redeem' THEN t.expense_rupees ELSE 0 END), 0) AS reward_expense_rupees
         FROM staff s
         LEFT JOIN transactions t ON ${joinFilters.join(' AND ')}
         WHERE s.shop_id = ?
         GROUP BY s.id
         ORDER BY sales_rupees DESC, s.name ASC`
      )
      .all(...params) as Row[];

    return rows.map((r) => ({
      staffId: String(r.staff_id),
      staffName: String(r.staff_name),
      email: String(r.email),
      active: Boolean(r.active),
      billsCount: Number(r.bills_count),
      salesRupees: Number(r.sales_rupees),
      pointsIssued: Number(r.points_issued),
      redemptionsCount: Number(r.redemptions_count),
      rewardExpenseRupees: Number(r.reward_expense_rupees),
    }));
  }

  // ---------------- OTP MANAGEMENT ----------------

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
    const id = uuid();
    const ts = nowIso();
    const expiresAt = new Date(Date.now() + (input.ttlSeconds ?? 300) * 1000).toISOString();

    this.withTransaction(() => {
      if (input.shopId) {
        this.db
          .prepare(
            `UPDATE otp_codes SET consumed_at = ?
             WHERE purpose = ? AND mobile_number = ? AND shop_id = ? AND consumed_at IS NULL`
          )
          .run(ts, input.purpose, input.mobileNumber, input.shopId);
      } else {
        this.db
          .prepare(
            `UPDATE otp_codes SET consumed_at = ?
             WHERE purpose = ? AND mobile_number = ? AND consumed_at IS NULL`
          )
          .run(ts, input.purpose, input.mobileNumber);
      }

      this.db
        .prepare(
          `INSERT INTO otp_codes (
            id, purpose, mobile_number, customer_id, shop_id, reward_id,
            code_hash, dev_plain_code, attempts, consumed_at, expires_at, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)`
        )
        .run(
          id,
          input.purpose,
          input.mobileNumber,
          input.customerId ?? null,
          input.shopId ?? null,
          input.rewardId ?? null,
          input.codeHash,
          input.devPlainCode ?? null,
          expiresAt,
          ts
        );
    });

    const row = this.db.prepare('SELECT * FROM otp_codes WHERE id = ?').get(id) as Row;
    return this.mapOtp(row);
  }

  async verifyAndConsumeOtp(input: {
    purpose: OtpPurpose;
    mobileNumber: string;
    codeHash: string;
    shopId?: string | null;
    rewardId?: string | null;
  }): Promise<OtpRecord> {
    const outcome = this.withTransaction<
      | { ok: true; record: OtpRecord }
      | { ok: false; code: string; message: string; status: number }
    >(() => {
      const row = (
        input.shopId
          ? this.db
              .prepare(
                `SELECT * FROM otp_codes
                 WHERE purpose = ? AND mobile_number = ? AND shop_id = ? AND consumed_at IS NULL
                 ORDER BY created_at DESC LIMIT 1`
              )
              .get(input.purpose, input.mobileNumber, input.shopId)
          : this.db
              .prepare(
                `SELECT * FROM otp_codes
                 WHERE purpose = ? AND mobile_number = ? AND consumed_at IS NULL
                 ORDER BY created_at DESC LIMIT 1`
              )
              .get(input.purpose, input.mobileNumber)
      ) as Row | undefined;

      if (!row) {
        return {
          ok: false,
          code: 'OTP_NOT_FOUND',
          message: 'No active OTP found. Please request a new OTP.',
          status: 400,
        };
      }
      const otp = this.mapOtp(row);
      if (otp.expiresAt < nowIso()) {
        return {
          ok: false,
          code: 'OTP_EXPIRED',
          message: 'This OTP has expired. Please request a new OTP.',
          status: 400,
        };
      }
      if (otp.attempts >= 5) {
        return {
          ok: false,
          code: 'OTP_LOCKED',
          message: 'Too many wrong OTP attempts. Request a new OTP.',
          status: 429,
        };
      }
      if (input.rewardId && otp.rewardId && otp.rewardId !== input.rewardId) {
        return {
          ok: false,
          code: 'OTP_REWARD_MISMATCH',
          message: 'This OTP was issued for a different reward.',
          status: 400,
        };
      }
      if (otp.codeHash !== input.codeHash) {
        // Return instead of throwing so the transaction COMMITS the incremented attempts counter
        this.db.prepare('UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ?').run(otp.id);
        return {
          ok: false,
          code: 'OTP_INVALID',
          message: 'Wrong OTP. Please check with the customer and try again.',
          status: 400,
        };
      }

      const consumedAt = nowIso();
      this.db.prepare('UPDATE otp_codes SET consumed_at = ? WHERE id = ?').run(consumedAt, otp.id);
      return { ok: true, record: { ...otp, consumedAt } };
    });

    if (!outcome.ok) {
      throw new DomainError(outcome.code, outcome.message, outcome.status);
    }
    return outcome.record;
  }

  async listActiveCustomerOtps(customerId: string) {
    const rows = this.db
      .prepare(
        `SELECT o.id, o.shop_id, s.name AS shop_name, r.title AS reward_title, o.dev_plain_code, o.expires_at
         FROM otp_codes o
         JOIN shops s ON s.id = o.shop_id
         LEFT JOIN rewards r ON r.id = o.reward_id
         WHERE o.customer_id = ?
           AND o.purpose = 'redeem_approval'
           AND o.consumed_at IS NULL
           AND o.dev_plain_code IS NOT NULL
           AND o.expires_at > ?
         ORDER BY o.created_at DESC`
      )
      .all(customerId, nowIso()) as Row[];

    return rows.map((r) => ({
      id: String(r.id),
      shopId: String(r.shop_id),
      shopName: String(r.shop_name),
      rewardTitle: String(r.reward_title || 'Reward'),
      devPlainCode: String(r.dev_plain_code),
      expiresAt: String(r.expires_at),
    }));
  }

  // ---------------- CORE LEDGER OPERATIONS ----------------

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
    const cleanBill = input.billNumber.trim().toUpperCase();

    return this.withTransaction(() => {
      if (input.idempotencyKey) {
        const replay = this.db
          .prepare('SELECT response_json FROM idempotency_keys WHERE key = ?')
          .get(input.idempotencyKey) as Row | undefined;
        if (replay) {
          const parsed = JSON.parse(String(replay.response_json)) as {
            transaction: Transaction;
            walletBalance: number;
          };
          return { ...parsed, idempotentReplay: true };
        }
      }

      const shopRow = this.db
        .prepare('SELECT * FROM shops WHERE id = ? AND active = 1')
        .get(input.shopId) as Row | undefined;
      if (!shopRow) {
        throw new DomainError('SHOP_NOT_FOUND', 'Shop is not active or does not exist.', 404);
      }
      const shop = this.mapShop(shopRow);

      const custRow = this.db
        .prepare('SELECT * FROM customers WHERE id = ?')
        .get(input.customerId) as Row | undefined;
      if (!custRow) {
        throw new DomainError('CUSTOMER_NOT_FOUND', 'Customer not found.', 404);
      }

      const points = Math.floor(input.amountRupees / shop.rupeesPerPoint);
      if (points < 1) {
        throw new DomainError(
          'AMOUNT_TOO_SMALL',
          `₹${input.amountRupees} is below the ₹${shop.rupeesPerPoint} minimum required to earn 1 point.`,
          400
        );
      }

      const ts = nowIso();
      let walletRow = this.db
        .prepare('SELECT * FROM wallets WHERE customer_id = ? AND shop_id = ?')
        .get(input.customerId, input.shopId) as Row | undefined;

      if (!walletRow) {
        const walletId = uuid();
        this.db
          .prepare('INSERT INTO wallets (id, customer_id, shop_id, points_balance, updated_at) VALUES (?, ?, ?, 0, ?)')
          .run(walletId, input.customerId, input.shopId, ts);
        walletRow = this.db.prepare('SELECT * FROM wallets WHERE id = ?').get(walletId) as Row;
      }

      const txId = uuid();
      const expiresAt =
        shop.pointsExpiryDays != null
          ? new Date(Date.now() + shop.pointsExpiryDays * 86400 * 1000).toISOString()
          : null;

      try {
        this.db
          .prepare(
            `INSERT INTO transactions (
              id, wallet_id, customer_id, shop_id, staff_id, staff_name,
              type, bill_number, amount_rupees, expense_rupees, points, note, expires_at, remaining_points, cancelled, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, 'earn', ?, ?, 0, ?, ?, ?, ?, 0, ?)`
          )
          .run(
            txId,
            String(walletRow.id),
            input.customerId,
            input.shopId,
            input.staffId,
            input.staffName,
            cleanBill,
            input.amountRupees,
            points,
            input.note ?? null,
            expiresAt,
            points,
            ts
          );
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg.includes('UNIQUE') || msg.includes('idx_unique_bill_per_shop')) {
          throw new DomainError(
            'DUPLICATE_BILL',
            `Bill ${cleanBill} was already used at ${shop.name}. No points added.`,
            409
          );
        }
        throw err;
      }

      const newBalance = Number(walletRow.points_balance) + points;
      this.db
        .prepare('UPDATE wallets SET points_balance = ?, updated_at = ? WHERE id = ?')
        .run(newBalance, ts, String(walletRow.id));

      const txRow = this.db
        .prepare(
          `SELECT t.*, c.name AS customer_name, c.qr_code_id AS customer_qr_code_id, s.name AS shop_name
           FROM transactions t
           JOIN customers c ON c.id = t.customer_id
           JOIN shops s ON s.id = t.shop_id
           WHERE t.id = ?`
        )
        .get(txId) as Row;
      const transaction = this.mapTransaction(txRow);

      if (input.idempotencyKey) {
        this.db
          .prepare('INSERT INTO idempotency_keys (key, shop_id, response_json, created_at) VALUES (?, ?, ?, ?)')
          .run(
            input.idempotencyKey,
            input.shopId,
            JSON.stringify({ transaction, walletBalance: newBalance }),
            ts
          );
      }

      return { transaction, walletBalance: newBalance, idempotentReplay: false };
    });
  }

  async redeemPoints(input: {
    shopId: string;
    customerId: string;
    staffId: string;
    staffName: string;
    rewardId: string;
  }): Promise<RedeemPointsResult> {
    return this.withTransaction(() => {
      const rewardRow = this.db
        .prepare('SELECT * FROM rewards WHERE id = ? AND shop_id = ? AND active = 1')
        .get(input.rewardId, input.shopId) as Row | undefined;
      if (!rewardRow) {
        throw new DomainError('REWARD_NOT_FOUND', 'Selected reward is not active at this shop.', 404);
      }
      const reward = this.mapReward(rewardRow);

      const walletRow = this.db
        .prepare('SELECT * FROM wallets WHERE customer_id = ? AND shop_id = ?')
        .get(input.customerId, input.shopId) as Row | undefined;
      const currentBalance = walletRow ? Number(walletRow.points_balance) : 0;

      if (!walletRow || currentBalance < reward.pointsCost) {
        throw new DomainError(
          'INSUFFICIENT_POINTS',
          `Not enough points. Customer has ${currentBalance} pts, but "${reward.title}" requires ${reward.pointsCost} pts.`,
          400
        );
      }

      let toDeduct = reward.pointsCost;
      const earnLots = this.db
        .prepare(
          `SELECT id, remaining_points FROM transactions
           WHERE wallet_id = ? AND type = 'earn' AND cancelled = 0 AND remaining_points > 0
           ORDER BY COALESCE(expires_at, '9999-12-31') ASC, created_at ASC`
        )
        .all(String(walletRow.id)) as Row[];

      for (const lot of earnLots) {
        if (toDeduct <= 0) break;
        const avail = Number(lot.remaining_points);
        const take = Math.min(avail, toDeduct);
        this.db
          .prepare('UPDATE transactions SET remaining_points = remaining_points - ? WHERE id = ?')
          .run(take, String(lot.id));
        toDeduct -= take;
      }

      const ts = nowIso();
      const newBalance = currentBalance - reward.pointsCost;
      this.db
        .prepare('UPDATE wallets SET points_balance = ?, updated_at = ? WHERE id = ?')
        .run(newBalance, ts, String(walletRow.id));

      const txId = uuid();
      this.db
        .prepare(
          `INSERT INTO transactions (
            id, wallet_id, customer_id, shop_id, staff_id, staff_name,
            type, amount_rupees, expense_rupees, points, reward_id, reward_title, cancelled, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, 'redeem', 0, ?, ?, ?, ?, 0, ?)`
        )
        .run(
          txId,
          String(walletRow.id),
          input.customerId,
          input.shopId,
          input.staffId,
          input.staffName,
          reward.costRupees,
          -reward.pointsCost,
          reward.id,
          reward.title,
          ts
        );

      const txRow = this.db
        .prepare(
          `SELECT t.*, c.name AS customer_name, c.qr_code_id AS customer_qr_code_id, s.name AS shop_name
           FROM transactions t
           JOIN customers c ON c.id = t.customer_id
           JOIN shops s ON s.id = t.shop_id
           WHERE t.id = ?`
        )
        .get(txId) as Row;

      return {
        transaction: this.mapTransaction(txRow),
        walletBalance: newBalance,
        reward,
      };
    });
  }

  async cancelBill(input: {
    transactionId: string;
    expectedShopId: string | null;
    staffId: string;
    staffName: string;
    reason?: string | null;
  }): Promise<CancelBillResult> {
    return this.withTransaction(() => {
      const origRow = this.db
        .prepare('SELECT * FROM transactions WHERE id = ?')
        .get(input.transactionId) as Row | undefined;

      if (!origRow || String(origRow.type) !== 'earn') {
        throw new DomainError('TRANSACTION_NOT_FOUND', 'Original earn bill transaction not found.', 404);
      }

      const origShopId = String(origRow.shop_id);
      if (input.expectedShopId !== null && origShopId !== input.expectedShopId) {
        throw new DomainError('FORBIDDEN_SHOP', 'You cannot cancel bills from another shop.', 403);
      }
      if (Boolean(origRow.cancelled)) {
        throw new DomainError('ALREADY_CANCELLED', 'This bill has already been cancelled.', 409);
      }

      const walletRow = this.db
        .prepare('SELECT * FROM wallets WHERE id = ?')
        .get(String(origRow.wallet_id)) as Row;
      const origPoints = Number(origRow.points);
      const currentBalance = Number(walletRow.points_balance);

      if (currentBalance < origPoints) {
        throw new DomainError(
          'POINTS_ALREADY_REDEEMED',
          `Cannot cancel bill ${origRow.bill_number}: its points (${origPoints}) were already redeemed.`,
          409
        );
      }

      const ts = nowIso();
      this.db
        .prepare('UPDATE transactions SET cancelled = 1, remaining_points = 0 WHERE id = ?')
        .run(input.transactionId);

      const newBalance = currentBalance - origPoints;
      this.db
        .prepare('UPDATE wallets SET points_balance = ?, updated_at = ? WHERE id = ?')
        .run(newBalance, ts, String(walletRow.id));

      const cancelTxId = uuid();
      this.db
        .prepare(
          `INSERT INTO transactions (
            id, wallet_id, customer_id, shop_id, staff_id, staff_name,
            type, bill_number, amount_rupees, expense_rupees, points, reference_tx_id, note, cancelled, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, 'cancel', ?, 0, 0, ?, ?, ?, 0, ?)`
        )
        .run(
          cancelTxId,
          String(walletRow.id),
          String(origRow.customer_id),
          origShopId,
          input.staffId,
          input.staffName,
          origRow.bill_number == null ? null : String(origRow.bill_number),
          -origPoints,
          input.transactionId,
          input.reason ?? 'Bill cancelled',
          ts
        );

      const txRow = this.db
        .prepare(
          `SELECT t.*, c.name AS customer_name, c.qr_code_id AS customer_qr_code_id, s.name AS shop_name
           FROM transactions t
           JOIN customers c ON c.id = t.customer_id
           JOIN shops s ON s.id = t.shop_id
           WHERE t.id = ?`
        )
        .get(cancelTxId) as Row;

      return { transaction: this.mapTransaction(txRow), walletBalance: newBalance };
    });
  }

  async expirePoints(asOfIso?: string): Promise<ExpirePointsResult> {
    const cutoff = asOfIso || nowIso();
    return this.withTransaction(() => {
      const expiredLots = this.db
        .prepare(
          `SELECT * FROM transactions
           WHERE type = 'earn'
             AND cancelled = 0
             AND remaining_points > 0
             AND expires_at IS NOT NULL
             AND expires_at <= ?`
        )
        .all(cutoff) as Row[];

      let expiredCount = 0;
      let totalExpired = 0;
      const ts = nowIso();

      for (const lot of expiredLots) {
        const ptsToExpire = Number(lot.remaining_points);
        const walletRow = this.db
          .prepare('SELECT * FROM wallets WHERE id = ?')
          .get(String(lot.wallet_id)) as Row | undefined;
        if (!walletRow) continue;

        const actualDeduct = Math.min(ptsToExpire, Number(walletRow.points_balance));
        this.db.prepare('UPDATE transactions SET remaining_points = 0 WHERE id = ?').run(String(lot.id));

        if (actualDeduct > 0) {
          this.db
            .prepare('UPDATE wallets SET points_balance = points_balance - ?, updated_at = ? WHERE id = ?')
            .run(actualDeduct, ts, String(walletRow.id));

          this.db
            .prepare(
              `INSERT INTO transactions (
                id, wallet_id, customer_id, shop_id, staff_id, staff_name,
                type, bill_number, amount_rupees, expense_rupees, points, reference_tx_id, note, cancelled, created_at
              ) VALUES (?, ?, ?, ?, NULL, 'System Expiry', 'expire', ?, 0, 0, ?, ?, ?, 0, ?)`
            )
            .run(
              uuid(),
              String(walletRow.id),
              String(lot.customer_id),
              String(lot.shop_id),
              lot.bill_number == null ? null : String(lot.bill_number),
              -actualDeduct,
              String(lot.id),
              'Points expired per shop policy',
              ts
            );

          expiredCount += 1;
          totalExpired += actualDeduct;
        }
      }

      return { expiredTransactionsCount: expiredCount, totalPointsExpired: totalExpired };
    });
  }

  async purgeOldData(retentionDays = 30, asOfIso?: string): Promise<PurgeOldDataResult> {
    const baseMs = asOfIso ? new Date(asOfIso).getTime() : Date.now();
    const cutoffIso = new Date(baseMs - retentionDays * 86400 * 1000).toISOString();
    const cutoffDate = cutoffIso.slice(0, 10);

    return this.withTransaction(() => {
      // Clear self-references before deleting expired history rows
      this.db
        .prepare(
          `UPDATE transactions
           SET reference_tx_id = NULL
           WHERE reference_tx_id IN (SELECT id FROM transactions WHERE created_at < ?)`
        )
        .run(cutoffIso);

      const txDel = this.db
        .prepare('DELETE FROM transactions WHERE created_at < ?')
        .run(cutoffIso);
      const expDel = this.db
        .prepare('DELETE FROM cafe_expenses WHERE expense_date < ? OR created_at < ?')
        .run(cutoffDate, cutoffIso);
      const logDel = this.db
        .prepare('DELETE FROM activity_logs WHERE created_at < ?')
        .run(cutoffIso);

      this.db.prepare('DELETE FROM otp_codes WHERE created_at < ?').run(cutoffIso);
      this.db.prepare('DELETE FROM idempotency_keys WHERE created_at < ?').run(cutoffIso);

      return {
        transactionsRemoved: Number(txDel.changes || 0),
        expensesRemoved: Number(expDel.changes || 0),
        logsRemoved: Number(logDel.changes || 0),
        cutoffIso,
      };
    });
  }

  async maybeAutoPurge(retentionDays = 30): Promise<void> {
    const now = Date.now();
    if (now - this.lastAutoPurgeAt < 10 * 60 * 1000) return;
    this.lastAutoPurgeAt = now;
    await this.purgeOldData(retentionDays);
  }

  // ---------------- QUERIES & AUDIT LOGS ----------------

  async listTransactions(filters?: {
    shopId?: string;
    customerId?: string;
    search?: string;
    fromIso?: string;
    toIso?: string;
    limit?: number;
  }): Promise<Transaction[]> {
    const clauses: string[] = [];
    const params: Array<string | number> = [];

    if (filters?.shopId) {
      clauses.push('t.shop_id = ?');
      params.push(filters.shopId);
    }
    if (filters?.customerId) {
      clauses.push('t.customer_id = ?');
      params.push(filters.customerId);
    }
    if (filters?.fromIso) {
      clauses.push('t.created_at >= ?');
      params.push(filters.fromIso);
    }
    if (filters?.toIso) {
      clauses.push('t.created_at <= ?');
      params.push(filters.toIso);
    }
    if (filters?.search && filters.search.trim()) {
      const q = `%${filters.search.trim().toLowerCase()}%`;
      clauses.push(
        `(LOWER(COALESCE(t.bill_number, '')) LIKE ? OR LOWER(c.qr_code_id) LIKE ? OR LOWER(c.name) LIKE ? OR LOWER(t.staff_name) LIKE ? OR LOWER(t.type) LIKE ?)`
      );
      params.push(q, q, q, q, q);
    }

    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const limit = Math.min(filters?.limit ?? 200, 500);
    params.push(limit);

    const rows = this.db
      .prepare(
        `SELECT t.*, c.name AS customer_name, c.qr_code_id AS customer_qr_code_id, s.name AS shop_name
         FROM transactions t
         JOIN customers c ON c.id = t.customer_id
         JOIN shops s ON s.id = t.shop_id
         ${where}
         ORDER BY t.created_at DESC
         LIMIT ?`
      )
      .all(...params) as Row[];

    return rows.map((r) => this.mapTransaction(r));
  }

  async recordLog(input: {
    shopId?: string | null;
    actorName: string;
    actorRole: string;
    action: string;
    success: boolean;
    details: string;
  }): Promise<ActivityLog> {
    const id = uuid();
    const ts = nowIso();
    this.db
      .prepare(
        `INSERT INTO activity_logs (id, shop_id, actor_name, actor_role, action, success, details, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.shopId ?? null,
        input.actorName,
        input.actorRole,
        input.action,
        input.success ? 1 : 0,
        input.details,
        ts
      );
    return {
      id,
      shopId: input.shopId ?? null,
      actorName: input.actorName,
      actorRole: input.actorRole,
      action: input.action,
      success: input.success,
      details: input.details,
      createdAt: ts,
    };
  }

  async listLogs(filters?: {
    shopId?: string;
    search?: string;
    fromIso?: string;
    toIso?: string;
    limit?: number;
  }): Promise<ActivityLog[]> {
    const clauses: string[] = [];
    const params: Array<string | number> = [];

    if (filters?.shopId) {
      clauses.push('l.shop_id = ?');
      params.push(filters.shopId);
    }
    if (filters?.fromIso) {
      clauses.push('l.created_at >= ?');
      params.push(filters.fromIso);
    }
    if (filters?.toIso) {
      clauses.push('l.created_at <= ?');
      params.push(filters.toIso);
    }
    if (filters?.search && filters.search.trim()) {
      const q = `%${filters.search.trim().toLowerCase()}%`;
      clauses.push(
        `(LOWER(l.actor_name) LIKE ? OR LOWER(l.action) LIKE ? OR LOWER(l.details) LIKE ?)`
      );
      params.push(q, q, q);
    }

    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const limit = Math.min(filters?.limit ?? 200, 500);
    params.push(limit);

    const rows = this.db
      .prepare(
        `SELECT l.*, s.name AS shop_name
         FROM activity_logs l
         LEFT JOIN shops s ON s.id = l.shop_id
         ${where}
         ORDER BY l.created_at DESC
         LIMIT ?`
      )
      .all(...params) as Row[];

    return rows.map((r) => this.mapLog(r));
  }

  private estimateLiabilityRupees(shopId?: string): number {
    // Average rupee value per point per shop from active rewards (cost_rupees / points_cost)
    const rows = shopId
      ? (this.db
          .prepare(
            `SELECT w.shop_id, COALESCE(SUM(w.points_balance), 0) AS pts,
               COALESCE((SELECT AVG(CAST(r.cost_rupees AS REAL) / r.points_cost)
                         FROM rewards r WHERE r.shop_id = w.shop_id AND r.active = 1 AND r.points_cost > 0), 0.5) AS rate
             FROM wallets w WHERE w.shop_id = ? GROUP BY w.shop_id`
          )
          .all(shopId) as Row[])
      : (this.db
          .prepare(
            `SELECT w.shop_id, COALESCE(SUM(w.points_balance), 0) AS pts,
               COALESCE((SELECT AVG(CAST(r.cost_rupees AS REAL) / r.points_cost)
                         FROM rewards r WHERE r.shop_id = w.shop_id AND r.active = 1 AND r.points_cost > 0), 0.5) AS rate
             FROM wallets w GROUP BY w.shop_id`
          )
          .all() as Row[]);

    return Math.round(
      rows.reduce((sum, r) => sum + Number(r.pts || 0) * Number(r.rate || 0), 0) * 100
    ) / 100;
  }

  async getMetrics(shopId?: string, dateRange?: DateRangeFilter): Promise<ShopMetrics> {
    const txTimeClauses: string[] = [];
    const txTimeParams: string[] = [];
    if (dateRange?.fromIso) {
      txTimeClauses.push('created_at >= ?');
      txTimeParams.push(dateRange.fromIso);
    }
    if (dateRange?.toIso) {
      txTimeClauses.push('created_at <= ?');
      txTimeParams.push(dateRange.toIso);
    }
    const txTimeSql = txTimeClauses.length ? ` AND ${txTimeClauses.join(' AND ')}` : '';

    const expDateClauses: string[] = [];
    const expDateParams: string[] = [];
    if (dateRange?.fromDate) {
      expDateClauses.push('expense_date >= ?');
      expDateParams.push(dateRange.fromDate);
    }
    if (dateRange?.toDate) {
      expDateClauses.push('expense_date <= ?');
      expDateParams.push(dateRange.toDate);
    }
    const expDateSql = expDateClauses.length ? ` AND ${expDateClauses.join(' AND ')}` : '';

    if (shopId) {
      const customersCount = Number(
        (this.db.prepare('SELECT COUNT(DISTINCT customer_id) AS c FROM wallets WHERE shop_id = ?').get(shopId) as Row)
          .c
      );
      const repeatRow = this.db
        .prepare(
          `SELECT COUNT(*) AS c FROM (
             SELECT customer_id FROM transactions
             WHERE shop_id = ? AND type = 'earn' AND cancelled = 0${txTimeSql}
             GROUP BY customer_id HAVING COUNT(*) >= 2
           )`
        )
        .get(shopId, ...txTimeParams) as Row;
      const billsRow = this.db
        .prepare(
          `SELECT COUNT(*) AS cnt, COALESCE(SUM(amount_rupees), 0) AS sales, COALESCE(SUM(points), 0) AS pts
           FROM transactions WHERE shop_id = ? AND type = 'earn' AND cancelled = 0${txTimeSql}`
        )
        .get(shopId, ...txTimeParams) as Row;
      const redeemRow = this.db
        .prepare(
          `SELECT COUNT(*) AS cnt, COALESCE(SUM(ABS(points)), 0) AS pts, COALESCE(SUM(expense_rupees), 0) AS exp
           FROM transactions WHERE shop_id = ? AND type = 'redeem'${txTimeSql}`
        )
        .get(shopId, ...txTimeParams) as Row;
      const manualExpRow = this.db
        .prepare(`SELECT COALESCE(SUM(amount_rupees), 0) AS exp FROM cafe_expenses WHERE shop_id = ?${expDateSql}`)
        .get(shopId, ...expDateParams) as Row;
      const liabRow = this.db
        .prepare('SELECT COALESCE(SUM(points_balance), 0) AS pts FROM wallets WHERE shop_id = ?')
        .get(shopId) as Row;
      const blockedRow = this.db
        .prepare(`SELECT COUNT(*) AS cnt FROM activity_logs WHERE shop_id = ? AND success = 0${txTimeSql}`)
        .get(shopId, ...txTimeParams) as Row;

      const rewardExpenseRupees = Number(redeemRow.exp || 0);
      const manualExpenseRupees = Number(manualExpRow.exp || 0);

      return {
        shopsCount: 1,
        customersCount,
        repeatCustomersCount: Number(repeatRow.c || 0),
        billsCount: Number(billsRow.cnt),
        totalSalesRupees: Number(billsRow.sales || 0),
        pointsIssued: Number(billsRow.pts),
        rewardsRedeemed: Number(redeemRow.cnt),
        pointsRedeemed: Number(redeemRow.pts),
        rewardExpenseRupees,
        manualExpenseRupees,
        totalExpenseRupees: rewardExpenseRupees + manualExpenseRupees,
        activePointsLiability: Number(liabRow.pts),
        estimatedLiabilityRupees: this.estimateLiabilityRupees(shopId),
        blockedAttempts: Number(blockedRow.cnt),
      };
    }

    const shopsCount = Number((this.db.prepare('SELECT COUNT(*) AS c FROM shops WHERE active = 1').get() as Row).c);
    const customersCount = Number((this.db.prepare('SELECT COUNT(*) AS c FROM customers').get() as Row).c);
    const repeatRow = this.db
      .prepare(
        `SELECT COUNT(*) AS c FROM (
           SELECT customer_id FROM transactions
           WHERE type = 'earn' AND cancelled = 0${txTimeSql}
           GROUP BY customer_id HAVING COUNT(*) >= 2
         )`
      )
      .get(...txTimeParams) as Row;
    const billsRow = this.db
      .prepare(
        `SELECT COUNT(*) AS cnt, COALESCE(SUM(amount_rupees), 0) AS sales, COALESCE(SUM(points), 0) AS pts
         FROM transactions WHERE type = 'earn' AND cancelled = 0${txTimeSql}`
      )
      .get(...txTimeParams) as Row;
    const redeemRow = this.db
      .prepare(
        `SELECT COUNT(*) AS cnt, COALESCE(SUM(ABS(points)), 0) AS pts, COALESCE(SUM(expense_rupees), 0) AS exp
         FROM transactions WHERE type = 'redeem'${txTimeSql}`
      )
      .get(...txTimeParams) as Row;
    const expWhere = expDateClauses.length ? `WHERE ${expDateClauses.join(' AND ')}` : '';
    const manualExpRow = this.db
      .prepare(`SELECT COALESCE(SUM(amount_rupees), 0) AS exp FROM cafe_expenses ${expWhere}`)
      .get(...expDateParams) as Row;
    const liabRow = this.db
      .prepare('SELECT COALESCE(SUM(points_balance), 0) AS pts FROM wallets')
      .get() as Row;
    const blockedRow = this.db
      .prepare(`SELECT COUNT(*) AS cnt FROM activity_logs WHERE success = 0${txTimeSql}`)
      .get(...txTimeParams) as Row;

    const rewardExpenseRupees = Number(redeemRow.exp || 0);
    const manualExpenseRupees = Number(manualExpRow.exp || 0);

    return {
      shopsCount,
      customersCount,
      repeatCustomersCount: Number(repeatRow.c || 0),
      billsCount: Number(billsRow.cnt),
      totalSalesRupees: Number(billsRow.sales || 0),
      pointsIssued: Number(billsRow.pts),
      rewardsRedeemed: Number(redeemRow.cnt),
      pointsRedeemed: Number(redeemRow.pts),
      rewardExpenseRupees,
      manualExpenseRupees,
      totalExpenseRupees: rewardExpenseRupees + manualExpenseRupees,
      activePointsLiability: Number(liabRow.pts),
      estimatedLiabilityRupees: this.estimateLiabilityRupees(),
      blockedAttempts: Number(blockedRow.cnt),
    };
  }
}
