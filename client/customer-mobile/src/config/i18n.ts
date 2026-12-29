/**
 * Compact bilingual UI strings (en-IN / bn-IN) for Bhojora Customer Mobile (CP-06.05).
 */

export type AppLocale = 'en-IN' | 'bn-IN';

export const CUSTOMER_COPY = {
  'en-IN': {
    outOfServiceTitle: 'Outside delivery area',
    outOfServiceMessage: 'Sorry! Bhojora is not delivering to this location yet.',
    comingSoonMessage: 'This Gangasagar area is planned for a future expansion phase.',
    selectAnotherLocation: 'Select another location',
    detectMyLocation: 'Use current location',
    manualLocationLabel: 'Or search / pick a Gangasagar locality',
    savedAddressesHeading: 'Saved Addresses',
    noServiceableRestaurants: 'No restaurants can deliver to this location right now.',
    codPrimaryBadge: 'Cash on Delivery available',
    loginRequiredCheckout: 'Sign in required before placing an order.',
    cartInvalidForLocation:
      'Your selected restaurant cannot deliver to this new address. Please change location or clear your cart.',
  },
  'bn-IN': {
    outOfServiceTitle: 'ডেলিভারি এলাকার বাইরে',
    outOfServiceMessage: 'দুঃখিত! ভোজোরা এখনো এই ঠিকানায় ডেলিভারি করছে না।',
    comingSoonMessage: 'গঙ্গাসাগরের এই এলাকাটি ভবিষ্যতের সম্প্রসারণ পর্বে চালু হবে।',
    selectAnotherLocation: 'অন্য ঠিকানা নির্বাচন করুন',
    detectMyLocation: 'বর্তমান অবস্থান ব্যবহার করুন',
    manualLocationLabel: 'অথবা গঙ্গাসাগরের এলাকা নির্বাচন করুন',
    savedAddressesHeading: 'সংরক্ষিত ঠিকানা',
    noServiceableRestaurants: 'এই ঠিকানায় এখন কোনো রেস্তোরাঁ ডেলিভারি করছে না।',
    codPrimaryBadge: 'ক্যাশ অন ডেলিভারি উপলব্ধ',
    loginRequiredCheckout: 'অর্ডার করার আগে অনুগ্রহ করে লগইন করুন।',
    cartInvalidForLocation:
      'আপনার নির্বাচিত রেস্তোরাঁ এই নতুন ঠিকানায় ডেলিভারি করতে পারবে না। ঠিকানা পরিবর্তন করুন বা কার্ট খালি করুন।',
  },
} as const satisfies Record<AppLocale, Record<string, string>>;

export function getCopy(locale: AppLocale = 'en-IN') {
  return CUSTOMER_COPY[locale];
}
