import assert from 'node:assert/strict';
import {
  signAdminSessionToken,
  signOtpSessionToken,
  verifyAdminSessionToken,
  verifyOtpSessionToken,
} from '../src/middleware/auth.ts';
import { applyProductDiscount } from '../src/lib/pricing.ts';
import { computeBaseShippingFeeIrr, evaluatePromoForCart, type PromoCodeRule } from '../src/lib/promo.ts';
import { DEFAULT_AVATAR_SETTINGS, normalizeAvatarSettings } from '../src/lib/avatar.ts';
import {
  DEFAULT_ADMIN_SENDER_INFO,
  normalizeAdminSenderInfo,
  normalizeStorefrontFilterConfig,
} from '../src/lib/storefrontDefaults.ts';
import { formatMoney } from '../src/i18n/translations.ts';

// 1. OTP session token signing, tampering, and expiry checks
const otpToken = signOtpSessionToken('phone:+989121112233');
const otpDecoded = verifyOtpSessionToken(otpToken);
assert.equal(otpDecoded?.uid, 'phone:+989121112233');

const otpParts = otpToken.split('.');
const tamperedOtp = `${otpParts[0]}.${otpParts[1]}.${otpParts[2].slice(0, -1)}X`;
assert.equal(verifyOtpSessionToken(tamperedOtp), null);

const expiredOtp = signOtpSessionToken('phone:+989121112233', -5000);
assert.equal(verifyOtpSessionToken(expiredOtp), null);

// 2. Admin session token signing, scope isolation, tampering, and expiry checks
const adminToken = signAdminSessionToken('phone:+989120001111');
const adminDecoded = verifyAdminSessionToken(adminToken);
assert.equal(adminDecoded?.uid, 'phone:+989120001111');
assert.equal(verifyOtpSessionToken(adminToken), null);
assert.equal(verifyAdminSessionToken(otpToken), null);

const admParts = adminToken.split('.');
const tamperedAdmin = `${admParts[0]}.${admParts[1]}.${admParts[2].slice(0, -2)}AA`;
assert.equal(verifyAdminSessionToken(tamperedAdmin), null);

const expiredAdmin = signAdminSessionToken('phone:+989120001111', -1000);
assert.equal(verifyAdminSessionToken(expiredAdmin), null);

// 3. Pricing & Toman-only display checks
const discounted = applyProductDiscount(1000, 1_000_000, 25);
assert.equal(discounted.hasDiscount, true);
assert.equal(discounted.discountPercent, 25);
assert.equal(discounted.finalIrr, 750_000);

const cappedDiscount = applyProductDiscount(1000, 1_000_000, 150);
assert.equal(cappedDiscount.discountPercent, 95);
assert.equal(cappedDiscount.finalIrr, 50_000);

const negativeSafe = applyProductDiscount(-500, -1000, -10);
assert.equal(negativeSafe.finalIrr, 0);
assert.equal(negativeSafe.finalUsd, 0);

const enMoney = formatMoney(2000, 1_500_000, 'USD', 'en');
assert.ok(enMoney.includes('Toman'));
assert.ok(!enMoney.includes('$'));

const faMoney = formatMoney(2000, 1_500_000, 'IRR', 'fa');
assert.ok(faMoney.includes('تومان'));
assert.ok(!faMoney.includes('$'));

// 4. Promo code engine & free shipping verification
const baseRule = (overrides: Partial<PromoCodeRule>): PromoCodeRule => ({
  code: 'TEST10',
  discountType: 'percent',
  discountPercent: 10,
  discountAmountIrr: 0,
  maxDiscountIrr: null,
  freeShipping: false,
  scope: 'all',
  productIds: [],
  minOrderIrr: 0,
  maxOrderIrr: null,
  usageLimit: null,
  usedCount: 0,
  perUserLimit: 1,
  firstOrderOnly: false,
  startsAt: null,
  expiresAt: null,
  isActive: true,
  ...overrides,
});

const cart = [
  { productId: 1, unitPriceUsd: 1000, unitPriceIrr: 1_000_000, quantity: 1 },
  { productId: 2, unitPriceUsd: 2000, unitPriceIrr: 2_000_000, quantity: 1 },
];

// Percent with maxDiscountIrr cap + shipping fee
const resCap = evaluatePromoForCart({
  promo: baseRule({ discountPercent: 20, maxDiscountIrr: 400_000 }),
  items: cart,
  shippingFeeIrr: 65_000,
});
assert.equal(resCap.valid, true);
assert.equal(resCap.discountIrr, 400_000); // capped from 600,000
assert.equal(resCap.finalShippingFeeIrr, 65_000);
assert.equal(resCap.totalIrr, 2_665_000);

// Selected products only
const resSelected = evaluatePromoForCart({
  promo: baseRule({ discountPercent: 50, scope: 'selected', productIds: [1] }),
  items: cart,
  shippingFeeIrr: 65_000,
});
assert.equal(resSelected.valid, true);
assert.equal(resSelected.discountIrr, 500_000); // 50% of product #1 only
assert.deepEqual(resSelected.eligibleProductIds, [1]);

const resSelectedMissing = evaluatePromoForCart({
  promo: baseRule({ discountPercent: 50, scope: 'selected', productIds: [999] }),
  items: cart,
  shippingFeeIrr: 65_000,
});
assert.equal(resSelectedMissing.valid, false);

// Free shipping code
const resFreeShip = evaluatePromoForCart({
  promo: baseRule({ code: 'FREESHIP', discountType: 'free_shipping', discountPercent: 0, freeShipping: true }),
  items: cart,
  shippingFeeIrr: 65_000,
});
assert.equal(resFreeShip.valid, true);
assert.equal(resFreeShip.freeShipping, true);
assert.equal(resFreeShip.finalShippingFeeIrr, 0);
assert.equal(resFreeShip.shippingSavedIrr, 65_000);
assert.equal(resFreeShip.totalIrr, 3_000_000);

// Min & max purchase threshold
const resBelowMin = evaluatePromoForCart({
  promo: baseRule({ minOrderIrr: 5_000_000 }),
  items: cart,
  shippingFeeIrr: 65_000,
});
assert.equal(resBelowMin.valid, false);

const resAboveMax = evaluatePromoForCart({
  promo: baseRule({ maxOrderIrr: 2_500_000 }),
  items: cart,
  shippingFeeIrr: 65_000,
});
assert.equal(resAboveMax.valid, false);

// Fixed Toman + Free shipping + First order + Expiry + Limits
const resFixed = evaluatePromoForCart({
  promo: baseRule({ discountType: 'fixed_irr', discountAmountIrr: 350_000, freeShipping: true, firstOrderOnly: true }),
  items: cart,
  shippingFeeIrr: 65_000,
  userCompletedOrdersCount: 0,
});
assert.equal(resFixed.valid, true);
assert.equal(resFixed.discountIrr, 350_000);
assert.equal(resFixed.finalShippingFeeIrr, 0);
assert.equal(resFixed.totalIrr, 2_650_000);

const resNotFirstOrder = evaluatePromoForCart({
  promo: baseRule({ firstOrderOnly: true }),
  items: cart,
  userCompletedOrdersCount: 1,
});
assert.equal(resNotFirstOrder.valid, false);

const resPerUserReached = evaluatePromoForCart({
  promo: baseRule({ perUserLimit: 1 }),
  items: cart,
  userPromoUsedCount: 1,
});
assert.equal(resPerUserReached.valid, false);

const resExpired = evaluatePromoForCart({
  promo: baseRule({ expiresAt: new Date(Date.now() - 60_000) }),
  items: cart,
});
assert.equal(resExpired.valid, false);

assert.equal(computeBaseShippingFeeIrr(3_000_000, 65_000, 2_500_000), 0);
assert.equal(computeBaseShippingFeeIrr(1_000_000, 65_000, 2_500_000), 65_000);

// 5. Avatar settings sanitization & clamping
const clampedAvatar = normalizeAvatarSettings({
  zoom: 99,
  offsetX: -20,
  offsetY: 180,
  shape: 'squircle',
  ringStyle: 'pearl',
  filter: 'warm',
  showInCommunity: false,
  preset: 'ultra',
});
assert.equal(clampedAvatar.zoom, 2.5);
assert.equal(clampedAvatar.offsetX, 0);
assert.equal(clampedAvatar.offsetY, 100);
assert.equal(clampedAvatar.shape, 'squircle');
assert.equal(clampedAvatar.ringStyle, 'pearl');
assert.equal(clampedAvatar.filter, 'warm');
assert.equal(clampedAvatar.showInCommunity, false);
assert.equal(clampedAvatar.preset, 'ultra');

const defaultAvatar = normalizeAvatarSettings(undefined);
assert.deepEqual(defaultAvatar, DEFAULT_AVATAR_SETTINGS);

// 6. Admin postal sender info normalization & public storefront privacy boundary
const defaultSender = normalizeAdminSenderInfo(undefined);
assert.deepEqual(defaultSender, DEFAULT_ADMIN_SENDER_INFO);

const clampedSender = normalizeAdminSenderInfo({
  senderName: '  cafebioty dispatch  ',
  senderPhone: '09123456789',
  senderCity: 'تهران',
  senderAddress: 'X'.repeat(800),
  senderPostalCode: '1234567890',
});
assert.equal(clampedSender.senderName, 'cafebioty dispatch');
assert.equal(clampedSender.senderAddress.length, 500);
assert.equal(clampedSender.senderPostalCode, '1234567890');

const sanitizedPublicConfig = normalizeStorefrontFilterConfig({
  featuredTitleFa: 'پیشنهاد ویژه',
  senderInfo: clampedSender,
} as Record<string, unknown>);
assert.equal('senderInfo' in (sanitizedPublicConfig as Record<string, unknown>), false);

console.log('All auth token, pricing, promo rules, avatar, sender info, and currency security tests passed.');

