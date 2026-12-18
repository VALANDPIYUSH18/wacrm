import { normalizePhone } from '@/lib/whatsapp/phone-utils';

/**
 * Decide whether an incoming WhatsApp profile name should overwrite an
 * existing contact's `name`. Preserves any name saved by a CRM user
 * while still upgrading bare phone-number placeholders once a real
 * display name arrives.
 */
export function shouldAdoptIncomingContactName(
  existingName: string | null | undefined,
  existingPhone: string,
  incomingName: string | null | undefined
): boolean {
  const next = incomingName?.trim();
  if (!next) return false;

  const current = existingName?.trim();
  if (!current) return true;

  if (current === next) return false;

  const normPhone = normalizePhone(existingPhone);
  const normCurrent = normalizePhone(current);

  // Only replace if the saved name is literally just the contact's phone placeholder
  const isPhonePlaceholder =
    current === existingPhone.trim() ||
    (normPhone.length >= 6 && normCurrent === normPhone);

  return isPhonePlaceholder;
}
