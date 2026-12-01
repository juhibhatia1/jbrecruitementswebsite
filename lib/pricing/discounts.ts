export const YEAR_END_DISCOUNT_PERCENT = 25;
export const BUNDLE_ADDITIONAL_DISCOUNT_PERCENT = 10;
export const STANDARD_BUNDLE_DISCOUNT_PERCENT = 20;
export const BUNDLE_MIN_SERVICE_COUNT = 4;

export const PROMO_EXCLUDED_SERVICE_NAMES = new Set([
  "All Career Services Bundle",
  "Personal Branding Consultation",
  "LinkedIn Brand Launch",
  "LinkedIn Brand Launch (3 Months)",
  "LinkedIn Brand Authority",
  "LinkedIn Brand Authority (6 Months)",
]);

/**
 * The Year-End Discount (25% off every service + extra 10% off on 4+ services)
 * runs strictly throughout December. Using UTC month keeps server and client
 * calculations 100% consistent so checkout totals never mismatch.
 */
export function isYearEndDiscountActive(date: Date = new Date()): boolean {
  return date.getUTCMonth() === 11;
}

export function isPromoEligibleService(serviceTitle: string): boolean {
  return !PROMO_EXCLUDED_SERVICE_NAMES.has(serviceTitle);
}

/**
 * Returns the Year-End discounted unit price for an individual service when the
 * December promo is active (and the service is eligible).
 */
export function getDiscountedUnitPrice(
  basePrice: number,
  serviceTitle?: string,
  date: Date = new Date(),
): number {
  if (!Number.isFinite(basePrice) || basePrice <= 0) return basePrice;
  if (!isYearEndDiscountActive(date)) return basePrice;
  if (serviceTitle && !isPromoEligibleService(serviceTitle)) return basePrice;

  return Math.round(basePrice * (1 - YEAR_END_DISCOUNT_PERCENT / 100));
}

export interface OrderDiscountBreakdown {
  yearEndActive: boolean;
  originalSubtotal: number;
  eligibleSubtotal: number;
  eligibleCount: number;
  hasBundleBonus: boolean;
  yearEndDiscount: number;
  yearEndDiscountPercent: number;
  bundleDiscount: number;
  bundleDiscountPercent: number;
  totalDiscount: number;
  totalDiscountPercent: number;
  finalTotal: number;
}

/**
 * Authoritative order discount calculation shared across UI components and
 * `/api/checkout` so displayed prices and payment gateway amounts always match.
 */
export function calculateOrderDiscounts(
  items: ReadonlyArray<{ title: string; amount: number }>,
  date: Date = new Date(),
): OrderDiscountBreakdown {
  const yearEndActive = isYearEndDiscountActive(date);

  let originalSubtotal = 0;
  let eligibleSubtotal = 0;
  let eligibleCount = 0;
  let yearEndDiscount = 0;

  for (const item of items) {
    const price = Number.isFinite(item.amount) ? item.amount : 0;
    originalSubtotal += price;

    if (isPromoEligibleService(item.title)) {
      eligibleSubtotal += price;
      eligibleCount += 1;

      if (yearEndActive) {
        const discountedUnit = getDiscountedUnitPrice(price, item.title, date);
        yearEndDiscount += Math.max(0, price - discountedUnit);
      }
    }
  }

  const hasBundleBonus = eligibleCount >= BUNDLE_MIN_SERVICE_COUNT;

  if (yearEndActive) {
    const yearEndDiscountPercent = eligibleCount > 0 ? YEAR_END_DISCOUNT_PERCENT : 0;
    const bundleDiscountPercent = hasBundleBonus ? BUNDLE_ADDITIONAL_DISCOUNT_PERCENT : 0;
    const bundleDiscount = hasBundleBonus
      ? Math.round(eligibleSubtotal * (BUNDLE_ADDITIONAL_DISCOUNT_PERCENT / 100))
      : 0;
    const totalDiscount = yearEndDiscount + bundleDiscount;
    const totalDiscountPercent = yearEndDiscountPercent + bundleDiscountPercent;
    const finalTotal = Math.max(0, originalSubtotal - totalDiscount);

    return {
      yearEndActive: true,
      originalSubtotal,
      eligibleSubtotal,
      eligibleCount,
      hasBundleBonus,
      yearEndDiscount,
      yearEndDiscountPercent,
      bundleDiscount,
      bundleDiscountPercent,
      totalDiscount,
      totalDiscountPercent,
      finalTotal,
    };
  }

  const bundleDiscountPercent = hasBundleBonus ? STANDARD_BUNDLE_DISCOUNT_PERCENT : 0;
  const bundleDiscount = hasBundleBonus
    ? Math.round(eligibleSubtotal * (STANDARD_BUNDLE_DISCOUNT_PERCENT / 100))
    : 0;
  const finalTotal = Math.max(0, originalSubtotal - bundleDiscount);

  return {
    yearEndActive: false,
    originalSubtotal,
    eligibleSubtotal,
    eligibleCount,
    hasBundleBonus,
    yearEndDiscount: 0,
    yearEndDiscountPercent: 0,
    bundleDiscount,
    bundleDiscountPercent,
    totalDiscount: bundleDiscount,
    totalDiscountPercent: bundleDiscountPercent,
    finalTotal,
  };
}
