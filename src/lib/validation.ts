import { z } from 'zod';

export const mobileNumberSchema = z
  .string()
  .trim()
  .regex(/^[0-9]{10}$/, 'Enter a valid 10-digit Indian mobile number.');

export const otpCodeSchema = z
  .string()
  .trim()
  .regex(/^[0-9]{4,6}$/, 'Enter the numeric OTP code.');

export const customerSendOtpSchema = z.object({
  mobileNumber: mobileNumberSchema,
  name: z.string().trim().min(2, 'Enter your name (at least 2 characters).').max(80).optional(),
  consentAccepted: z.boolean().optional(),
});

export const customerVerifyOtpSchema = z.object({
  mobileNumber: mobileNumberSchema,
  otp: otpCodeSchema,
  name: z.string().trim().min(2).max(80).optional(),
  consentAccepted: z.boolean().optional(),
});

export const staffLoginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
  password: z.string().trim().min(6, 'Password must be at least 6 characters.'),
  portal: z.enum(['partner', 'admin']).optional(),
  expectedRole: z.enum(['cashier', 'shop_owner', 'platform_admin']).optional(),
});

export const ownerOnboardSchema = z.object({
  cafeName: z.string().trim().min(2, 'Cafe name must be at least 2 characters.').max(80),
  ownerName: z.string().trim().min(2, 'Owner name must be at least 2 characters.').max(80),
  ownerEmail: z.string().trim().toLowerCase().email('Enter a valid owner email address.'),
  ownerPassword: z.string().trim().min(6, 'Password must be at least 6 characters.').max(128),
  rupeesPerPoint: z.coerce.number().int().min(1, 'Earning rate must be at least ₹1 per point.').max(10000).default(10),
  pointsExpiryDays: z.union([z.coerce.number().int().min(1).max(3650), z.null()]).default(180),
  defaultRewardTitle: z.string().trim().min(2, 'Reward title is required.').max(100).default('Free Signature Drink'),
  defaultRewardPointsCost: z.coerce.number().int().min(1, 'Points cost must be at least 1.').max(1000000).default(50),
  defaultRewardCostRupees: z.coerce.number().min(0, 'Cafe cost cannot be negative.').max(100000).default(40),
});

export const earnPointsSchema = z.object({
  customerId: z.string().min(1, 'Customer is required.'),
  billNumber: z
    .string()
    .trim()
    .max(64, 'Bill number is too long.')
    .regex(/^[A-Za-z0-9\-_/]*$/, 'Bill number may only contain letters, numbers, -, _, /')
    .optional(),
  amountRupees: z.coerce
    .number()
    .positive('Amount must be greater than ₹0.')
    .max(500000, 'Amount exceeds maximum allowed per bill (₹5,00,000).'),
  note: z.string().trim().max(200).optional(),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
});

export const redeemSendOtpSchema = z.object({
  customerId: z.string().min(1, 'Customer is required.'),
  rewardId: z.string().min(1, 'Please choose a reward.'),
});

export const redeemConfirmSchema = z.object({
  customerId: z.string().min(1),
  rewardId: z.string().min(1),
  otp: otpCodeSchema,
});

export const updateShopRulesSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  rupeesPerPoint: z.coerce.number().int().min(1).max(10000),
  pointsExpiryDays: z.union([z.coerce.number().int().min(1).max(3650), z.null()]),
  active: z.boolean().optional(),
});

export const createRewardSchema = z.object({
  shopId: z.string().min(1).optional(),
  title: z.string().trim().min(2, 'Reward title is required.').max(100),
  description: z.string().trim().max(240).optional().default(''),
  pointsCost: z.coerce.number().int().min(1, 'Points cost must be at least 1.').max(1000000),
  costRupees: z.coerce.number().min(0, 'Reward rupee cost cannot be negative.').max(100000).default(0),
});

export const updateRewardSchema = z.object({
  title: z.string().trim().min(2).max(100).optional(),
  description: z.string().trim().max(240).optional(),
  pointsCost: z.coerce.number().int().min(1).max(1000000).optional(),
  costRupees: z.coerce.number().min(0).max(100000).optional(),
  active: z.boolean().optional(),
});

export const createExpenseSchema = z.object({
  shopId: z.string().min(1).optional(),
  category: z.enum(['rewards_promo', 'supplies', 'staff', 'utilities', 'rent', 'other']),
  title: z.string().trim().min(2, 'Expense description is required.').max(120),
  amountRupees: z.coerce.number().positive('Expense amount must be greater than ₹0.').max(10000000),
  expenseDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format.')
    .optional(),
  note: z.string().trim().max(240).optional(),
});

export const createStaffSchema = z.object({
  name: z.string().trim().min(2, 'Staff name is required.').max(80),
  email: z.string().trim().email('Valid email is required.'),
  password: z.string().min(6, 'Password must be at least 6 characters.').max(128),
  role: z.enum(['cashier', 'shop_owner']).optional(),
  shopId: z.string().min(1).optional(),
});

export const updateStaffSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  active: z.boolean().optional(),
  password: z.string().min(6).max(128).optional(),
});

export const createShopSchema = z.object({
  name: z.string().trim().min(2, 'Shop name is required.').max(80),
  rupeesPerPoint: z.coerce.number().int().min(1).max(10000).default(10),
  pointsExpiryDays: z.union([z.coerce.number().int().min(1).max(3650), z.null()]).default(180),
  defaultRewardTitle: z.string().trim().min(2).max(100).default('₹50 Reward Discount'),
  defaultRewardPointsCost: z.coerce.number().int().min(1).max(1000000).default(100),
  defaultRewardCostRupees: z.coerce.number().min(0).max(100000).default(50),
  ownerName: z.string().trim().min(2).max(80).optional(),
  ownerEmail: z.string().trim().email().optional(),
  ownerPassword: z.string().min(6).max(128).optional(),
});

export const cancelBillSchema = z.object({
  transactionId: z.string().min(1, 'Transaction ID is required.'),
  reason: z.string().trim().max(200).optional(),
});

const safeHttpUrlSchema = z
  .string()
  .trim()
  .url('Enter a valid image URL.')
  .max(600)
  .refine(
    (val) => {
      try {
        const u = new URL(val);
        return u.protocol === 'https:' || u.protocol === 'http:';
      } catch {
        return false;
      }
    },
    'Only http:// or https:// image URLs are allowed.'
  );

export const createMenuItemSchema = z.object({
  name: z.string().trim().min(2, 'Item name is required.').max(100),
  category: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().max(240).optional(),
  priceRupees: z.coerce.number().min(1, 'Price must be at least ₹1.').max(100000).optional(),
  imageUrl: safeHttpUrlSchema.optional(),
  dietary: z.enum(['veg', 'non_veg', 'egg']).optional(),
  badge: z.string().trim().max(40).nullable().optional(),
});

export const bulkGenerateMenuSchema = z.object({
  rawInput: z.string().trim().min(2, 'Enter at least one item name.').max(4000),
  replaceExisting: z.boolean().optional().default(false),
});

export const updateMenuItemSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  category: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().max(240).optional(),
  priceRupees: z.coerce.number().min(1).max(100000).optional(),
  imageUrl: safeHttpUrlSchema.optional(),
  dietary: z.enum(['veg', 'non_veg', 'egg']).optional(),
  badge: z.string().trim().max(40).nullable().optional(),
  available: z.boolean().optional(),
});

export const createMenuOrderSchema = z.object({
  customerName: z.string().trim().min(1, 'Enter your name.').max(80),
  tableNumber: z.string().trim().min(1, 'Enter table number or "Takeaway".').max(40),
  mobileNumber: z
    .string()
    .trim()
    .regex(/^([0-9]{10})?$/, 'Enter a valid 10-digit mobile number or leave blank.')
    .optional(),
  note: z.string().trim().max(240).optional(),
  items: z
    .array(
      z.object({
        menuItemId: z.string().min(1),
        quantity: z.coerce.number().int().min(1).max(50),
      })
    )
    .min(1, 'Add at least one item to place an order.')
    .max(50),
});

export const updateMenuOrderStatusSchema = z.object({
  status: z.enum(['pending', 'preparing', 'ready', 'served', 'cancelled']),
});
