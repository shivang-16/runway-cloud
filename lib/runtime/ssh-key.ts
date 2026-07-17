import fs from "node:fs";
import path from "node:path";

export function loadSshPrivateKey(): string {
  const keyPath = process.env.RUNWAY_RUNTIME_SSH_KEY_PATH;

  if (keyPath && fs.existsSync(keyPath)) {
    return fs.readFileSync(keyPath, "utf8");
  }

  const inlineKey = process.env.SSH_PRIVATE_KEY;

  if (inlineKey?.includes("BEGIN OPENSSH PRIVATE KEY")) {
    return inlineKey;
  }

  const envPath = path.join(process.cwd(), ".env.local");

  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, "utf8");
    const match = content.match(
      /SSH_PRIVATE_KEY=(-----BEGIN OPENSSH PRIVATE KEY-----[\s\S]*?-----END OPENSSH PRIVATE KEY-----)/,
    );

    if (match?.[1]) {
      return match[1];
    }
  }

  throw new Error(
    "SSH private key not found. Set SSH_PRIVATE_KEY in .env.local or RUNWAY_RUNTIME_SSH_KEY_PATH",
  );
}
