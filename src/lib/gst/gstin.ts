export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

const GSTIN_CHARSET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export const GST_STATE_CODES: Record<string, string> = {
  '01': 'Jammu and Kashmir',
  '02': 'Himachal Pradesh',
  '03': 'Punjab',
  '04': 'Chandigarh',
  '05': 'Uttarakhand',
  '06': 'Haryana',
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  '10': 'Bihar',
  '11': 'Sikkim',
  '12': 'Arunachal Pradesh',
  '13': 'Nagaland',
  '14': 'Manipur',
  '15': 'Mizoram',
  '16': 'Tripura',
  '17': 'Meghalaya',
  '18': 'Assam',
  '19': 'West Bengal',
  '20': 'Jharkhand',
  '21': 'Odisha',
  '22': 'Chhattisgarh',
  '23': 'Madhya Pradesh',
  '24': 'Gujarat',
  '25': 'Daman and Diu',
  '26': 'Dadra and Nagar Haveli and Daman and Diu',
  '27': 'Maharashtra',
  '28': 'Andhra Pradesh (Pre-bifurcation)',
  '29': 'Karnataka',
  '30': 'Goa',
  '31': 'Lakshadweep',
  '32': 'Kerala',
  '33': 'Tamil Nadu',
  '34': 'Puducherry',
  '35': 'Andaman and Nicobar Islands',
  '36': 'Telangana',
  '37': 'Andhra Pradesh',
  '38': 'Ladakh',
  '97': 'Other Territory',
};

const PAN_ENTITY_TYPES: Record<string, string> = {
  P: 'Proprietorship / Individual',
  C: 'Company',
  H: 'Hindu Undivided Family (HUF)',
  F: 'Partnership / LLP',
  A: 'Association of Persons (AOP)',
  T: 'Trust',
  B: 'Body of Individuals (BOI)',
  L: 'Local Authority',
  J: 'Artificial Juridical Person',
  G: 'Government',
};

export interface GstProfileData {
  gstin: string;
  valid: boolean;
  checksumValid: boolean;
  pan: string;
  stateCode: string;
  stateName: string | null;
  entityType: string | null;
  legalName: string | null;
  tradeName: string | null;
  status: string | null;
  taxpayerType: string | null;
  registrationDate: string | null;
  address: string | null;
  source: 'live_api' | 'decoded_gstin';
  liveLookupConfigured: boolean;
  warning?: string | null;
}

export function normalizeGstin(raw: string): string {
  return raw.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 15);
}

/**
 * Compute the 15th check digit of an Indian GSTIN using the official
 * base-36 weighted mod-36 Luhn variant on the first 14 characters.
 */
export function computeGstinCheckDigit(gstin14: string): string | null {
  if (gstin14.length < 14) return null;
  const upper = gstin14.slice(0, 14).toUpperCase();
  let sum = 0;

  for (let i = 0; i < 14; i++) {
    const codePoint = GSTIN_CHARSET.indexOf(upper[i]);
    if (codePoint === -1) return null;
    const factor = i % 2 === 0 ? 1 : 2;
    const product = codePoint * factor;
    const quotient = Math.floor(product / 36);
    const remainder = product % 36;
    sum += quotient + remainder;
  }

  const checkCodePoint = (36 - (sum % 36)) % 36;
  return GSTIN_CHARSET[checkCodePoint] ?? null;
}

export function validateGstin(raw: string): {
  valid: boolean;
  checksumValid: boolean;
  normalized: string;
  error?: string;
} {
  const normalized = normalizeGstin(raw);
  if (normalized.length !== 15) {
    return {
      valid: false,
      checksumValid: false,
      normalized,
      error: 'GSTIN must be 15 characters (e.g. 27AABCU9603R1ZM)',
    };
  }

  if (!GSTIN_REGEX.test(normalized)) {
    return {
      valid: false,
      checksumValid: false,
      normalized,
      error: 'Invalid GSTIN format. Check state code, PAN, and character 14 ("Z").',
    };
  }

  const expectedCheck = computeGstinCheckDigit(normalized.slice(0, 14));
  const checksumValid = expectedCheck === normalized[14];
  if (!checksumValid) {
    return {
      valid: false,
      checksumValid: false,
      normalized,
      error: 'GSTIN check digit is invalid — please double-check the 15th character.',
    };
  }

  return { valid: true, checksumValid: true, normalized };
}

/**
 * Decode guaranteed structural metadata directly from a valid GSTIN
 * (State Code, State Name, PAN, Entity Constitution) with zero network calls.
 */
export function decodeGstinMetadata(
  raw: string,
  liveLookupConfigured = false
): GstProfileData | null {
  const check = validateGstin(raw);
  if (!check.valid) return null;

  const gstin = check.normalized;
  const stateCode = gstin.slice(0, 2);
  const pan = gstin.slice(2, 12);
  const entityCode = pan[3];

  return {
    gstin,
    valid: true,
    checksumValid: check.checksumValid,
    pan,
    stateCode,
    stateName: GST_STATE_CODES[stateCode] ?? null,
    entityType: PAN_ENTITY_TYPES[entityCode] ?? null,
    legalName: null,
    tradeName: null,
    status: null,
    taxpayerType: null,
    registrationDate: null,
    address: null,
    source: 'decoded_gstin',
    liveLookupConfigured,
  };
}

/** Format a structured GSTN principal-place address object into a readable line. */
export function formatGstAddress(raw: unknown): string | null {
  if (!raw) return null;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    return trimmed || null;
  }
  if (typeof raw !== 'object') return null;

  const obj = raw as Record<string, unknown>;
  if (typeof obj.adr === 'string' && obj.adr.trim()) {
    return obj.adr.trim();
  }
  const nested = (obj.addr && typeof obj.addr === 'object' ? obj.addr : obj) as Record<
    string,
    unknown
  >;

  const parts = [
    nested.bno,
    nested.flno,
    nested.bnm,
    nested.st,
    nested.loc,
    nested.dst,
    nested.city,
    nested.stcd,
    nested.pncd,
  ]
    .map((v) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : ''))
    .filter(Boolean);

  return parts.length > 0 ? parts.join(', ') : null;
}

function pickStr(...values: unknown[]): string | null {
  for (const v of values) {
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return null;
}

/**
 * Normalize common GSP / GST aggregator payloads (Sandbox.co.in, GSTINCheck,
 * AppyFlow, ClearTax, MasterGST) into our canonical `GstProfileData` shape.
 */
export function normalizeGstApiPayload(
  gstin: string,
  payload: Record<string, unknown>
): GstProfileData | null {
  const base = decodeGstinMetadata(gstin, true);
  if (!base) return null;

  // Unwrap `{ data: { ... } }` or `{ taxpayerInfo: { ... } }` envelopes.
  const nested =
    (payload.data && typeof payload.data === 'object'
      ? (payload.data as Record<string, unknown>)
      : null) ??
    (payload.taxpayerInfo && typeof payload.taxpayerInfo === 'object'
      ? (payload.taxpayerInfo as Record<string, unknown>)
      : null) ??
    payload;

  const inner =
    nested.data && typeof nested.data === 'object'
      ? (nested.data as Record<string, unknown>)
      : nested;

  const legalName = pickStr(inner.lgnm, inner.legalName, inner.legal_name, inner.name);
  const tradeName = pickStr(inner.tradeNam, inner.tradeName, inner.trade_name);
  const status = pickStr(inner.sts, inner.status, inner.gstStatus);
  const taxpayerType = pickStr(inner.dty, inner.pty, inner.taxpayerType, inner.taxpayer_type);
  const entityType =
    pickStr(inner.ctb, inner.constitution, inner.entityType, inner.entity_type) ??
    base.entityType;
  const registrationDate = pickStr(
    inner.rgdt,
    inner.registrationDate,
    inner.registration_date
  );
  const address =
    formatGstAddress(inner.pradr) ??
    formatGstAddress(inner.principalPlaceOfBusiness) ??
    pickStr(inner.address, inner.adr);

  const pradrObj =
    inner.pradr && typeof inner.pradr === 'object'
      ? (inner.pradr as Record<string, unknown>)
      : null;
  const pradrAddr =
    pradrObj?.addr && typeof pradrObj.addr === 'object'
      ? (pradrObj.addr as Record<string, unknown>)
      : null;
  const stateName =
    base.stateName ??
    pickStr(pradrAddr?.stcd, inner.state, inner.stateName);

  if (!legalName && !tradeName && !address && !status) {
    return null;
  }

  return {
    ...base,
    legalName,
    tradeName: tradeName ?? legalName,
    status,
    taxpayerType,
    entityType,
    registrationDate,
    address,
    stateName,
    source: 'live_api',
    liveLookupConfigured: true,
  };
}
