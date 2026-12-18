-- ============================================================
-- 050_contacts_phone_country.sql
-- Add automatic phone_country derivation + filtering index on contacts
-- so multi-region CRM teams can segment contacts by country code.
-- ============================================================

ALTER TABLE contacts
  ADD COLUMN IF NOT EXISTS phone_country TEXT;

CREATE OR REPLACE FUNCTION public.derive_phone_country(p_phone TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  digits TEXT;
BEGIN
  IF p_phone IS NULL OR length(trim(p_phone)) = 0 THEN
    RETURN NULL;
  END IF;

  digits := regexp_replace(p_phone, '[^0-9]', '', 'g');
  IF length(digits) < 7 THEN
    RETURN NULL;
  END IF;

  -- Strip international 00 prefix if present
  IF digits LIKE '00%' THEN
    digits := substr(digits, 3);
  END IF;

  -- Match longest prefixes first
  IF digits LIKE '971%' THEN RETURN 'AE'; END IF;
  IF digits LIKE '966%' THEN RETURN 'SA'; END IF;
  IF digits LIKE '880%' THEN RETURN 'BD'; END IF;
  IF digits LIKE '977%' THEN RETURN 'NP'; END IF;
  IF digits LIKE '974%' THEN RETURN 'QA'; END IF;
  IF digits LIKE '968%' THEN RETURN 'OM'; END IF;
  IF digits LIKE '965%' THEN RETURN 'KW'; END IF;
  IF digits LIKE '973%' THEN RETURN 'BH'; END IF;
  IF digits LIKE '234%' THEN RETURN 'NG'; END IF;
  IF digits LIKE '254%' THEN RETURN 'KE'; END IF;
  IF digits LIKE '353%' THEN RETURN 'IE'; END IF;
  IF digits LIKE '351%' THEN RETURN 'PT'; END IF;

  IF digits LIKE '91%' THEN RETURN 'IN'; END IF;
  IF digits LIKE '92%' THEN RETURN 'PK'; END IF;
  IF digits LIKE '94%' THEN RETURN 'LK'; END IF;
  IF digits LIKE '65%' THEN RETURN 'SG'; END IF;
  IF digits LIKE '60%' THEN RETURN 'MY'; END IF;
  IF digits LIKE '62%' THEN RETURN 'ID'; END IF;
  IF digits LIKE '63%' THEN RETURN 'PH'; END IF;
  IF digits LIKE '66%' THEN RETURN 'TH'; END IF;
  IF digits LIKE '84%' THEN RETURN 'VN'; END IF;
  IF digits LIKE '61%' THEN RETURN 'AU'; END IF;
  IF digits LIKE '64%' THEN RETURN 'NZ'; END IF;
  IF digits LIKE '44%' THEN RETURN 'GB'; END IF;
  IF digits LIKE '49%' THEN RETURN 'DE'; END IF;
  IF digits LIKE '33%' THEN RETURN 'FR'; END IF;
  IF digits LIKE '34%' THEN RETURN 'ES'; END IF;
  IF digits LIKE '39%' THEN RETURN 'IT'; END IF;
  IF digits LIKE '31%' THEN RETURN 'NL'; END IF;
  IF digits LIKE '41%' THEN RETURN 'CH'; END IF;
  IF digits LIKE '81%' THEN RETURN 'JP'; END IF;
  IF digits LIKE '82%' THEN RETURN 'KR'; END IF;
  IF digits LIKE '86%' THEN RETURN 'CN'; END IF;
  IF digits LIKE '55%' THEN RETURN 'BR'; END IF;
  IF digits LIKE '52%' THEN RETURN 'MX'; END IF;
  IF digits LIKE '27%' THEN RETURN 'ZA'; END IF;
  IF digits LIKE '20%' THEN RETURN 'EG'; END IF;
  IF digits LIKE '90%' THEN RETURN 'TR'; END IF;

  IF digits LIKE '1%' THEN RETURN 'US'; END IF;

  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.contacts_set_phone_country_tg()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.phone_country IS NULL OR length(trim(NEW.phone_country)) = 0 THEN
      NEW.phone_country := public.derive_phone_country(NEW.phone);
    END IF;
  ELSIF NEW.phone IS DISTINCT FROM OLD.phone THEN
    NEW.phone_country := public.derive_phone_country(NEW.phone);
  ELSIF NEW.phone_country IS NULL OR length(trim(NEW.phone_country)) = 0 THEN
    NEW.phone_country := public.derive_phone_country(NEW.phone);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_contacts_set_phone_country ON contacts;
CREATE TRIGGER trg_contacts_set_phone_country
  BEFORE INSERT OR UPDATE OF phone, phone_country ON contacts
  FOR EACH ROW
  EXECUTE FUNCTION public.contacts_set_phone_country_tg();

UPDATE contacts
SET phone_country = public.derive_phone_country(phone)
WHERE phone_country IS NULL
  AND phone IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_contacts_account_phone_country
  ON contacts (account_id, phone_country)
  WHERE phone_country IS NOT NULL;
