import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";

const PREFIX = "enc:v1:";

/**
 * Encrypt env values at rest (AES-256-GCM).
 * bcrypt is one-way and cannot be decrypted for redeploys — use AES instead.
 */
function getEncryptionKey(): Buffer {
  const raw =
    process.env.RUNWAY_ENV_ENCRYPTION_KEY ||
    process.env.CLERK_SECRET_KEY ||
    process.env.MONGODB_URI ||
    "runway-dev-env-secret";

  return createHash("sha256").update(raw).digest();
}

export function encryptEnvValue(plain: string): string {
  if (!plain) return "";
  if (plain.startsWith(PREFIX)) return plain;

  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(plain, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return `${PREFIX}${iv.toString("base64url")}:${tag.toString("base64url")}:${encrypted.toString("base64url")}`;
}

export function decryptEnvValue(stored: string): string {
  if (!stored) return "";
  if (!stored.startsWith(PREFIX)) return stored;

  const body = stored.slice(PREFIX.length);
  const [ivB64, tagB64, dataB64] = body.split(":");
  if (!ivB64 || !tagB64 || !dataB64) {
    throw new Error("Invalid encrypted env value");
  }

  const decipher = createDecipheriv(
    "aes-256-gcm",
    getEncryptionKey(),
    Buffer.from(ivB64, "base64url"),
  );
  decipher.setAuthTag(Buffer.from(tagB64, "base64url"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64url")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

export function encryptEnvVars(
  envVars: Array<{ key: string; value: string }>,
): Array<{ key: string; value: string }> {
  return envVars.map((item) => ({
    key: item.key,
    value: encryptEnvValue(item.value),
  }));
}

export function decryptEnvVars(
  envVars: Array<{ key: string; value?: string }>,
): Array<{ key: string; value: string }> {
  return envVars.map((item) => ({
    key: item.key,
    value: decryptEnvValue(item.value ?? ""),
  }));
}

export function maskEnvVars(
  envVars: Array<{ key: string; value?: string }>,
): Array<{ key: string; value: string; masked: true }> {
  return envVars.map((item) => ({
    key: item.key,
    value: item.value ? "••••••••" : "",
    masked: true as const,
  }));
}
