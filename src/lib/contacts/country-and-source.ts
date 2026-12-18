export interface CountryOption {
  code: string;
  name: string;
  dial: string;
}

export const COUNTRY_OPTIONS: CountryOption[] = [
  { code: 'IN', name: 'India', dial: '+91' },
  { code: 'AE', name: 'UAE', dial: '+971' },
  { code: 'US', name: 'US / Canada', dial: '+1' },
  { code: 'GB', name: 'United Kingdom', dial: '+44' },
  { code: 'SG', name: 'Singapore', dial: '+65' },
  { code: 'SA', name: 'Saudi Arabia', dial: '+966' },
  { code: 'AU', name: 'Australia', dial: '+61' },
  { code: 'DE', name: 'Germany', dial: '+49' },
  { code: 'FR', name: 'France', dial: '+33' },
  { code: 'MY', name: 'Malaysia', dial: '+60' },
  { code: 'ID', name: 'Indonesia', dial: '+62' },
  { code: 'PH', name: 'Philippines', dial: '+63' },
  { code: 'TH', name: 'Thailand', dial: '+66' },
  { code: 'PK', name: 'Pakistan', dial: '+92' },
  { code: 'BD', name: 'Bangladesh', dial: '+880' },
  { code: 'NP', name: 'Nepal', dial: '+977' },
  { code: 'LK', name: 'Sri Lanka', dial: '+94' },
  { code: 'QA', name: 'Qatar', dial: '+974' },
  { code: 'OM', name: 'Oman', dial: '+968' },
  { code: 'KW', name: 'Kuwait', dial: '+965' },
  { code: 'BH', name: 'Bahrain', dial: '+973' },
  { code: 'ZA', name: 'South Africa', dial: '+27' },
  { code: 'NG', name: 'Nigeria', dial: '+234' },
  { code: 'BR', name: 'Brazil', dial: '+55' },
  { code: 'MX', name: 'Mexico', dial: '+52' },
  { code: 'JP', name: 'Japan', dial: '+81' },
];

const SORTED_PREFIXES = [...COUNTRY_OPTIONS].sort(
  (a, b) => b.dial.replace('+', '').length - a.dial.replace('+', '').length
);

/**
 * Derive ISO-3166 alpha-2 country code from an international phone number.
 */
export function extractPhoneCountryCode(phone: string | null | undefined): string | null {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, '');
  if (digits.length < 7) return null;
  if (digits.startsWith('00')) digits = digits.slice(2);

  for (const entry of SORTED_PREFIXES) {
    const prefix = entry.dial.replace('+', '');
    if (digits.startsWith(prefix)) {
      return entry.code;
    }
  }
  return null;
}

export function getCountryLabel(code: string | null | undefined): string | null {
  if (!code) return null;
  const upper = code.toUpperCase();
  const match = COUNTRY_OPTIONS.find((c) => c.code === upper);
  return match ? `${match.name} (${match.dial})` : upper;
}

export const REFERRAL_SOURCES = [
  { value: 'whatsapp_inbound', label: 'WhatsApp Inbound' },
  { value: 'ctwa_ad', label: 'Click-to-WhatsApp Ad' },
  { value: 'instagram_dm', label: 'Instagram DM' },
  { value: 'messenger', label: 'Facebook Messenger' },
  { value: 'manual', label: 'Manual Entry' },
  { value: 'csv_import', label: 'CSV Import' },
  { value: 'api', label: 'Public API' },
  { value: 'shopify', label: 'Shopify' },
  { value: 'woocommerce', label: 'WooCommerce' },
  { value: 'partner_referral', label: 'Partner Referral' },
] as const;

export function getReferralSourceLabel(source: string | null | undefined): string | null {
  if (!source) return null;
  const found = REFERRAL_SOURCES.find((s) => s.value === source);
  if (found) return found.label;
  return source
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
