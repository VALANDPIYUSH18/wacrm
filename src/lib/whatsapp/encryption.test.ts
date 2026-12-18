import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { decrypt, encrypt, isLegacyFormat, needsKeyRotation, rotateCiphertext } from "./encryption";

const KEY_HEX = process.env.ENCRYPTION_KEY!;

function cbcEncryptLegacy(plaintext: string): string {
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(
    "aes-256-cbc",
    Buffer.from(KEY_HEX, "hex"),
    iv,
  );
  let ct = cipher.update(plaintext, "utf8", "hex");
  ct += cipher.final("hex");
  return `${iv.toString("hex")}:${ct}`;
}

describe("encryption", () => {
  describe("encrypt / decrypt round-trip", () => {
    it("recovers the original plaintext", () => {
      const ct = encrypt("EAAG... fake WhatsApp token");
      expect(decrypt(ct)).toBe("EAAG... fake WhatsApp token");
    });

    it("produces three colon-separated parts (GCM)", () => {
      const ct = encrypt("anything");
      expect(ct.split(":")).toHaveLength(3);
    });

    it("uses a fresh IV per encrypt so identical plaintexts produce different ciphertexts", () => {
      const a = encrypt("same input");
      const b = encrypt("same input");
      expect(a).not.toBe(b);
      expect(decrypt(a)).toBe("same input");
      expect(decrypt(b)).toBe("same input");
    });

    it("roundtrips empty string", () => {
      const ct = encrypt("");
      expect(decrypt(ct)).toBe("");
    });

    it("roundtrips multibyte UTF-8", () => {
      const ct = encrypt("token-✓-🔐-žąsis");
      expect(decrypt(ct)).toBe("token-✓-🔐-žąsis");
    });
  });

  describe("GCM authentication", () => {
    it("rejects ciphertext tampered after encryption", () => {
      const ct = encrypt("secret");
      const [ivHex, ctHex, tagHex] = ct.split(":");
      // Flip a byte in the ciphertext body — auth tag will mismatch.
      const tamperedCtHex =
        (parseInt(ctHex.slice(0, 2), 16) ^ 0xff).toString(16).padStart(2, "0") +
        ctHex.slice(2);
      expect(() =>
        decrypt(`${ivHex}:${tamperedCtHex}:${tagHex}`),
      ).toThrow();
    });

    it("rejects a swapped auth tag", () => {
      const ct = encrypt("secret");
      const [ivHex, ctHex] = ct.split(":");
      const bogusTag = "00".repeat(16);
      expect(() => decrypt(`${ivHex}:${ctHex}:${bogusTag}`)).toThrow();
    });

    it("rejects a GCM IV of the wrong length", () => {
      const ct = encrypt("secret");
      const [, ctHex, tagHex] = ct.split(":");
      const shortIv = "00".repeat(8); // 8 bytes ≠ 12
      expect(() => decrypt(`${shortIv}:${ctHex}:${tagHex}`)).toThrow(
        /GCM IV length/,
      );
    });

    it("rejects a GCM auth tag of the wrong length", () => {
      const ct = encrypt("secret");
      const [ivHex, ctHex] = ct.split(":");
      const shortTag = "00".repeat(8); // 8 bytes ≠ 16
      expect(() => decrypt(`${ivHex}:${ctHex}:${shortTag}`)).toThrow(
        /auth-tag length/,
      );
    });
  });

  describe("legacy CBC compatibility (read-only)", () => {
    it("decrypts a CBC blob produced by the previous codepath", () => {
      const legacy = cbcEncryptLegacy("old-token");
      expect(decrypt(legacy)).toBe("old-token");
    });

    it("rejects a CBC blob with the wrong IV length", () => {
      // 8-byte IV (16 hex chars) instead of 16 bytes.
      const bogus = "00".repeat(8) + ":" + "00".repeat(16);
      expect(() => decrypt(bogus)).toThrow(/CBC IV length/);
    });
  });

  describe("format detection", () => {
    it("isLegacyFormat returns true for two-part CBC strings", () => {
      const legacy = cbcEncryptLegacy("anything");
      expect(isLegacyFormat(legacy)).toBe(true);
    });

    it("isLegacyFormat returns false for three-part GCM strings", () => {
      const modern = encrypt("anything");
      expect(isLegacyFormat(modern)).toBe(false);
    });
  });

  describe("malformed input", () => {
    it("throws on a single-token blob (no colons)", () => {
      expect(() => decrypt("not-encrypted-at-all")).toThrow(
        /unrecognised format/,
      );
    });

    it("throws on a four-part blob", () => {
      expect(() => decrypt("aa:bb:cc:dd")).toThrow(/unrecognised format/);
    });
  });

  describe("versioned key rotation (#826)", () => {
    it("encrypts with v2 prefix when ENCRYPTION_KEY_ID is set and decrypts after rotating keys", () => {
      const origKey = process.env.ENCRYPTION_KEY;
      const origKeyId = process.env.ENCRYPTION_KEY_ID;
      const origPrev = process.env.ENCRYPTION_PREVIOUS_KEYS;

      const oldKeyHex = KEY_HEX;
      const newKeyHex = crypto.randomBytes(32).toString("hex");

      try {
        process.env.ENCRYPTION_KEY_ID = "k1";
        const v2Ciphertext = encrypt("rotated-secret-token");
        expect(v2Ciphertext.startsWith("v2:k1:")).toBe(true);
        expect(needsKeyRotation(v2Ciphertext)).toBe(false);

        process.env.ENCRYPTION_KEY = newKeyHex;
        process.env.ENCRYPTION_KEY_ID = "k2";
        process.env.ENCRYPTION_PREVIOUS_KEYS = `k1:${oldKeyHex}`;

        expect(decrypt(v2Ciphertext)).toBe("rotated-secret-token");
        expect(needsKeyRotation(v2Ciphertext)).toBe(true);

        const reEncrypted = rotateCiphertext(v2Ciphertext);
        expect(reEncrypted.startsWith("v2:k2:")).toBe(true);
        expect(needsKeyRotation(reEncrypted)).toBe(false);
        expect(decrypt(reEncrypted)).toBe("rotated-secret-token");
      } finally {
        process.env.ENCRYPTION_KEY = origKey;
        if (origKeyId === undefined) delete process.env.ENCRYPTION_KEY_ID;
        else process.env.ENCRYPTION_KEY_ID = origKeyId;
        if (origPrev === undefined) delete process.env.ENCRYPTION_PREVIOUS_KEYS;
        else process.env.ENCRYPTION_PREVIOUS_KEYS = origPrev;
      }
    });
  });
});
