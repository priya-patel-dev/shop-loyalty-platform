import fs from 'node:fs';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it } from 'vitest';
import { signSessionToken, verifySessionToken, getSessionTtlSeconds } from '@/lib/auth/session';
import { hashOtp, hashPassword } from '@/lib/auth/password';
import { SqliteLoyaltyStore } from '@/lib/db/sqlite-store';
import { parseQuickMenuInput } from '@/lib/menu-catalog';
import { isDevOtpMode, sendSmsOtp } from '@/lib/otp/msg91';
import { verifySameOrigin } from '@/lib/security/csrf';
import { checkRateLimit, resetRateLimitsForTests } from '@/lib/security/rate-limit';
import { escapeHtml, isSafeHttpUrl } from '@/lib/security/sanitize';
import { createMenuItemSchema } from '@/lib/validation';

describe('Security Regression Suite', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    resetRateLimitsForTests();
  });

  it('fails closed in production when SESSION_SECRET is unset or too short', () => {
    process.env = { ...originalEnv, NODE_ENV: 'production', SESSION_SECRET: '' };
    expect(() =>
      signSessionToken({
        id: 'u1',
        role: 'platform_admin',
        name: 'Admin',
        shopId: null,
      })
    ).toThrow(/SESSION_SECRET/);

    process.env.SESSION_SECRET = 'short-secret';
    expect(() =>
      signSessionToken({
        id: 'u1',
        role: 'platform_admin',
        name: 'Admin',
        shopId: null,
      })
    ).toThrow(/SESSION_SECRET/);

    // Verify a valid >=32 char secret works and rejects tampered signatures
    process.env.SESSION_SECRET = 'a'.repeat(40);
    const tok = signSessionToken({
      id: 'u1',
      role: 'platform_admin',
      name: 'Admin',
      shopId: null,
    });
    expect(verifySessionToken(tok)?.id).toBe('u1');
    expect(verifySessionToken(`${tok}tampered`)).toBeNull();
    expect(getSessionTtlSeconds('platform_admin')).toBeLessThan(getSessionTtlSeconds('customer'));
  });

  it('disables dev OTP exposure in production unless explicitly allowed', async () => {
    process.env = {
      ...originalEnv,
      NODE_ENV: 'production',
      MSG91_AUTH_KEY: '',
      MSG91_TEMPLATE_ID: '',
      ALLOW_DEV_OTP: '',
      NEXT_PUBLIC_DEV_OTP_MODE: 'true',
    };
    expect(isDevOtpMode()).toBe(false);
    await expect(
      sendSmsOtp({ mobileNumber: '9000000001', otp: '1234', contextLabel: 'Test' })
    ).rejects.toThrow(/SMS OTP provider is not configured/);
  });

  it('enforces rate limits with 429 and Retry-After', () => {
    expect(checkRateLimit({ key: 'ip:1', limit: 2, windowMs: 60_000 })).toBeNull();
    expect(checkRateLimit({ key: 'ip:1', limit: 2, windowMs: 60_000 })).toBeNull();
    const blocked = checkRateLimit({ key: 'ip:1', limit: 2, windowMs: 60_000 });
    expect(blocked?.status).toBe(429);
    expect(blocked?.headers.get('Retry-After')).toBeTruthy();
  });

  it('blocks cross-origin CSRF requests while allowing same-origin', () => {
    const sameOriginReq = new NextRequest('https://shop.example.com/api/auth/logout', {
      method: 'POST',
      headers: { host: 'shop.example.com', origin: 'https://shop.example.com' },
    });
    expect(verifySameOrigin(sameOriginReq)).toBeNull();

    const evilReq = new NextRequest('https://shop.example.com/api/auth/logout', {
      method: 'POST',
      headers: { host: 'shop.example.com', origin: 'https://evil.attacker.com' },
    });
    expect(verifySameOrigin(evilReq)?.status).toBe(403);
  });

  it('escapes HTML and rejects unsafe URL schemes', () => {
    const escaped = escapeHtml('<script>alert("xss")</script>');
    expect(escaped).not.toContain('<script>');
    expect(escaped).toContain('&lt;script&gt;');

    expect(isSafeHttpUrl('https://images.unsplash.com/photo-123')).toBe(true);
    expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeHttpUrl('data:text/html,<script>alert(1)</script>')).toBe(false);

    expect(
      createMenuItemSchema.safeParse({
        name: 'Chai',
        imageUrl: 'javascript:alert(1)',
      }).success
    ).toBe(false);
    expect(
      createMenuItemSchema.safeParse({
        name: 'Chai',
        imageUrl: 'https://images.unsplash.com/photo-1561336313-0bd5e0b27ec8',
      }).success
    ).toBe(true);
  });

  it('bounds token lengths in quick menu parser to resist ReDoS', () => {
    const hugeToken = `Latte${' '.repeat(300)}150`;
    const drafts = parseQuickMenuInput(hugeToken);
    expect(drafts).toHaveLength(0);
  });

  it('prevents shop_owner from modifying peer owners or cross-shop staff', async () => {
    const store = new SqliteLoyaltyStore(':memory:');
    const peerOwner = await store.createStaff({
      shopId: 'shop-chai',
      name: 'Peer Owner',
      email: 'peer@chai.local',
      passwordHash: hashPassword('StrongPass123!'),
      role: 'shop_owner',
    });

    await expect(
      store.updateStaff(peerOwner.id, 'shop-chai', { active: false })
    ).rejects.toMatchObject({ code: 'FORBIDDEN_ROLE' });

    await expect(
      store.updateStaff('cashier-fresh', 'shop-chai', { active: false })
    ).rejects.toMatchObject({ code: 'FORBIDDEN_SHOP' });
  });

  it('enforces single-use OTP, reward binding, and max-attempt lockout', async () => {
    const store = new SqliteLoyaltyStore(':memory:');
    const rewards = await store.listRewards('shop-chai');
    const r1 = rewards[0];
    const r2 = rewards[1];

    const salt = 'redeem:shop-chai:9000000001';
    const goodHash = hashOtp('4321', salt);
    await store.createOtp({
      purpose: 'redeem_approval',
      mobileNumber: '9000000001',
      customerId: 'cust-asha',
      shopId: 'shop-chai',
      rewardId: r1.id,
      codeHash: goodHash,
      ttlSeconds: 300,
    });

    // Wrong reward ID rejected
    await expect(
      store.verifyAndConsumeOtp({
        purpose: 'redeem_approval',
        mobileNumber: '9000000001',
        codeHash: goodHash,
        shopId: 'shop-chai',
        rewardId: r2.id,
      })
    ).rejects.toMatchObject({ code: 'OTP_REWARD_MISMATCH' });

    // Correct OTP succeeds once
    await store.verifyAndConsumeOtp({
      purpose: 'redeem_approval',
      mobileNumber: '9000000001',
      codeHash: goodHash,
      shopId: 'shop-chai',
      rewardId: r1.id,
    });

    // Replay rejected
    await expect(
      store.verifyAndConsumeOtp({
        purpose: 'redeem_approval',
        mobileNumber: '9000000001',
        codeHash: goodHash,
        shopId: 'shop-chai',
        rewardId: r1.id,
      })
    ).rejects.toMatchObject({ code: 'OTP_NOT_FOUND' });

    // Brute-force lockout after 5 wrong tries
    await store.createOtp({
      purpose: 'customer_auth',
      mobileNumber: '9000000099',
      codeHash: hashOtp('1111', 'customer_auth:9000000099'),
      ttlSeconds: 300,
    });
    for (let i = 0; i < 5; i++) {
      await expect(
        store.verifyAndConsumeOtp({
          purpose: 'customer_auth',
          mobileNumber: '9000000099',
          codeHash: hashOtp('9999', 'customer_auth:9000000099'),
        })
      ).rejects.toMatchObject({ code: 'OTP_INVALID' });
    }
    await expect(
      store.verifyAndConsumeOtp({
        purpose: 'customer_auth',
        mobileNumber: '9000000099',
        codeHash: hashOtp('1111', 'customer_auth:9000000099'),
      })
    ).rejects.toMatchObject({ code: 'OTP_LOCKED' });
  });

  it('skips demo account seeding in production when ALLOW_DEMO_SEED is unset', async () => {
    process.env = { ...originalEnv, NODE_ENV: 'production', ALLOW_DEMO_SEED: '' };
    const store = new SqliteLoyaltyStore(':memory:');
    expect(await store.listShops(true)).toHaveLength(0);
    expect(await store.getStaffByEmail('admin@loyalty.local')).toBeNull();
  });

  it('keeps Supabase store and migration 006 hardening guarantees intact', () => {
    const supabaseStore = fs.readFileSync(
      path.resolve('src/lib/db/supabase-store.ts'),
      'utf8'
    );
    expect(supabaseStore).toContain("existing.role !== 'cashier'");
    expect(supabaseStore).toContain('verify_and_consume_otp_rpc');
    expect(supabaseStore).not.toContain('.or(`qr_code_id.ilike.');

    const migration006 = fs.readFileSync(
      path.resolve('supabase/migrations/006_security_hardening.sql'),
      'utf8'
    );
    expect(migration006).toContain('revoke all on function public.earn_points_rpc');
    expect(migration006).toContain('revoke all on function public.redeem_points_rpc');
    expect(migration006).toContain('revoke all on function public.cancel_bill_rpc');
    expect(migration006).toContain('revoke all on function public.purge_old_data_rpc');
    expect(migration006).toContain('revoke all on function public.verify_and_consume_otp_rpc');
    expect(migration006).toContain('set search_path = public');
  });
});
