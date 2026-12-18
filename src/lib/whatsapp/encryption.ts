import crypto from 'crypto'

/**
 * WhatsApp & integration token encryption with optional versioned key rotation (#826).
 *
 * Formats supported:
 *   - `v2:<keyId>:<iv-hex>:<ciphertext-hex>:<authTag-hex>` (versioned GCM when ENCRYPTION_KEY_ID is set)
 *   - `<iv-hex>:<ciphertext-hex>:<authTag-hex>`            (unversioned GCM, default when ENCRYPTION_KEY_ID is unset)
 *   - `<iv-hex>:<ciphertext-hex>`                          (legacy CBC, decrypt-only)
 */

const GCM_IV_LENGTH = 12
const CBC_IV_LENGTH = 16
const AUTH_TAG_LENGTH = 16

interface KeyEntry {
  id: string
  buf: Buffer
}

function getActiveKeyHex(): string {
  const key = process.env.ENCRYPTION_KEY
  if (!key) {
    throw new Error('ENCRYPTION_KEY is not configured')
  }
  return key
}

function getActiveKeyId(): string | null {
  const id = process.env.ENCRYPTION_KEY_ID?.trim()
  return id ? id : null
}

function getKeyRing(): KeyEntry[] {
  const entries: KeyEntry[] = [
    {
      id: getActiveKeyId() ?? 'default',
      buf: Buffer.from(getActiveKeyHex(), 'hex'),
    },
  ]

  const prev = process.env.ENCRYPTION_PREVIOUS_KEYS?.trim()
  if (prev) {
    for (const rawItem of prev.split(',')) {
      const item = rawItem.trim()
      if (!item) continue
      const colonIdx = item.indexOf(':')
      if (colonIdx > 0) {
        const id = item.slice(0, colonIdx).trim()
        const hex = item.slice(colonIdx + 1).trim()
        if (/^[0-9a-f]{64}$/i.test(hex)) {
          entries.push({ id, buf: Buffer.from(hex, 'hex') })
        }
      } else if (/^[0-9a-f]{64}$/i.test(item)) {
        entries.push({ id: `prev-${entries.length}`, buf: Buffer.from(item, 'hex') })
      }
    }
  }

  return entries
}

function decryptGcmWithKey(
  keyBuf: Buffer,
  iv: Buffer,
  ctHex: string,
  authTag: Buffer,
): string {
  const decipher = crypto.createDecipheriv('aes-256-gcm', keyBuf, iv)
  decipher.setAuthTag(authTag)
  let decrypted = decipher.update(ctHex, 'hex', 'utf8')
  decrypted += decipher.final('utf8')
  return decrypted
}

function decryptCbcWithKey(
  keyBuf: Buffer,
  iv: Buffer,
  ctHex: string,
): string {
  const decipher = crypto.createDecipheriv('aes-256-cbc', keyBuf, iv)
  let decrypted = decipher.update(ctHex, 'hex', 'utf8')
  decrypted += decipher.final('utf8')
  return decrypted
}

export function encrypt(text: string): string {
  const iv = crypto.randomBytes(GCM_IV_LENGTH)
  const cipher = crypto.createCipheriv(
    'aes-256-gcm',
    Buffer.from(getActiveKeyHex(), 'hex'),
    iv,
  )
  let encrypted = cipher.update(text, 'utf8', 'hex')
  encrypted += cipher.final('hex')
  const authTag = cipher.getAuthTag()
  const payload = `${iv.toString('hex')}:${encrypted}:${authTag.toString('hex')}`
  const keyId = getActiveKeyId()
  return keyId ? `v2:${keyId}:${payload}` : payload
}

export function decrypt(encryptedText: string): string {
  const parts = encryptedText.split(':')
  const ring = getKeyRing()

  // Versioned GCM: v2:<keyId>:<iv>:<ct>:<tag>
  if (parts.length === 5 && parts[0] === 'v2') {
    const [, keyId, ivHex, ctHex, tagHex] = parts
    const iv = Buffer.from(ivHex, 'hex')
    if (iv.length !== GCM_IV_LENGTH) {
      throw new Error(`Encrypted token has unexpected GCM IV length ${iv.length}`)
    }
    const authTag = Buffer.from(tagHex, 'hex')
    if (authTag.length !== AUTH_TAG_LENGTH) {
      throw new Error(
        `Encrypted token has unexpected GCM auth-tag length ${authTag.length}`,
      )
    }

    const ordered = [
      ...ring.filter((k) => k.id === keyId),
      ...ring.filter((k) => k.id !== keyId),
    ]
    let lastErr: unknown
    for (const candidate of ordered) {
      try {
        return decryptGcmWithKey(candidate.buf, iv, ctHex, authTag)
      } catch (err) {
        lastErr = err
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error('Failed to decrypt token')
  }

  // Unversioned GCM: <iv>:<ct>:<tag>
  if (parts.length === 3) {
    const [ivHex, ctHex, tagHex] = parts
    const iv = Buffer.from(ivHex, 'hex')
    if (iv.length !== GCM_IV_LENGTH) {
      throw new Error(
        `Encrypted token has unexpected GCM IV length ${iv.length}`,
      )
    }
    const authTag = Buffer.from(tagHex, 'hex')
    if (authTag.length !== AUTH_TAG_LENGTH) {
      throw new Error(
        `Encrypted token has unexpected GCM auth-tag length ${authTag.length}`,
      )
    }
    let lastErr: unknown
    for (const candidate of ring) {
      try {
        return decryptGcmWithKey(candidate.buf, iv, ctHex, authTag)
      } catch (err) {
        lastErr = err
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error('Failed to decrypt token')
  }

  // Legacy CBC (read-only)
  if (parts.length === 2) {
    const [ivHex, ctHex] = parts
    const iv = Buffer.from(ivHex, 'hex')
    if (iv.length !== CBC_IV_LENGTH) {
      throw new Error(
        `Encrypted token has unexpected CBC IV length ${iv.length}`,
      )
    }
    let lastErr: unknown
    for (const candidate of ring) {
      try {
        return decryptCbcWithKey(candidate.buf, iv, ctHex)
      } catch (err) {
        lastErr = err
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error('Failed to decrypt token')
  }

  throw new Error(
    `Encrypted token has unrecognised format (expected 1 or 2 colons, got ${
      parts.length - 1
    })`,
  )
}

/**
 * True for legacy CBC ciphertexts (2 colon-separated parts).
 */
export function isLegacyFormat(encryptedText: string): boolean {
  return encryptedText.split(':').length === 2
}

/**
 * True when an encrypted blob should be lazily re-encrypted under the active key
 * (legacy CBC, or encrypted under an older/unversioned key when ENCRYPTION_KEY_ID is active).
 */
export function needsKeyRotation(encryptedText: string): boolean {
  if (isLegacyFormat(encryptedText)) return true
  const activeId = getActiveKeyId()
  if (!activeId) return false
  const parts = encryptedText.split(':')
  if (parts.length === 5 && parts[0] === 'v2') {
    return parts[1] !== activeId
  }
  return true
}

/**
 * Decrypt and re-encrypt a token under the current active key / keyId.
 */
export function rotateCiphertext(encryptedText: string): string {
  return encrypt(decrypt(encryptedText))
}
