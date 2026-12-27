import crypto from "crypto";
import { AppError, getEncryptionKeyEnv } from "./env";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;

export function encryptSecret(plaintext: string): string {
  const key = getEncryptionKeyEnv();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return [
    iv.toString("base64url"),
    tag.toString("base64url"),
    encrypted.toString("base64url"),
  ].join(".");
}

export function decryptSecret(payload: string): string {
  const key = getEncryptionKeyEnv();
  const parts = payload.split(".");
  if (parts.length !== 3) {
    throw new AppError("Format credential terenkripsi tidak valid.", 500, "CRYPTO_ERROR");
  }
  const [ivB64, tagB64, dataB64] = parts;
  const iv = Buffer.from(ivB64, "base64url");
  const tag = Buffer.from(tagB64, "base64url");
  const encrypted = Buffer.from(dataB64, "base64url");
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([
    decipher.update(encrypted),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

export function sha256Hex(input: string): string {
  return crypto.createHash("sha256").update(input, "utf8").digest("hex");
}

export function timingSafeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function signOAuthState(payload: object): string {
  const key = getEncryptionKeyEnv();
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = crypto
    .createHmac("sha256", key)
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${signature}`;
}

export function verifyOAuthState<T>(state: string): T {
  const key = getEncryptionKeyEnv();
  const parts = state.split(".");
  if (parts.length !== 2) {
    throw new AppError("OAuth state tidak valid.", 400, "INVALID_OAUTH_STATE");
  }
  const [encoded, signature] = parts;
  const expected = crypto
    .createHmac("sha256", key)
    .update(encoded)
    .digest("base64url");
  if (!timingSafeEqualString(signature, expected)) {
    throw new AppError("Signature OAuth state tidak valid.", 400, "INVALID_OAUTH_STATE");
  }
  return JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as T;
}
