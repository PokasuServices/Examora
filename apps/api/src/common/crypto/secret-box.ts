import * as crypto from "node:crypto";
import { Injectable, InternalServerErrorException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { AppConfig } from "../../config/configuration";

const PREFIX = "v1:";

/** A 32-byte key from any passphrase of 32+ characters. */
export const deriveKey = (passphrase: string): Buffer =>
  crypto.createHash("sha256").update(`examora-secret-box:${passphrase}`).digest();

/** AES-256-GCM: "v1:" + base64(iv | tag | ciphertext). */
export function seal(plain: string, key: Buffer): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return PREFIX + Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}

/** Throws if the value was tampered with or sealed under another key. */
export function open(sealed: string, key: Buffer): string {
  if (!sealed.startsWith(PREFIX)) throw new Error("Not a sealed value");
  const raw = Buffer.from(sealed.slice(PREFIX.length), "base64");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
}

/**
 * Secrets kept in the database (ADR-0031), e.g. a client's own gateway keys.
 * Production needs SECRETS_KEY; elsewhere a key is derived from the JWT secret
 * so a fresh checkout works without extra setup.
 */
@Injectable()
export class SecretBoxService {
  private key: Buffer | null = null;

  constructor(private readonly configService: ConfigService) {}

  private keyOrThrow(): Buffer {
    if (this.key) return this.key;
    const app = this.configService.getOrThrow<AppConfig>("app");
    if (app.secretsKey) this.key = deriveKey(app.secretsKey);
    else if (app.nodeEnv !== "production") this.key = deriveKey(`dev:${app.auth.accessSecret}`);
    else throw new InternalServerErrorException("SECRETS_KEY is not set on the server");
    return this.key;
  }

  seal(plain: string): string {
    return seal(plain, this.keyOrThrow());
  }

  open(sealed: string): string {
    try {
      return open(sealed, this.keyOrThrow());
    } catch {
      throw new InternalServerErrorException(
        "A saved secret can't be read; enter it again in settings",
      );
    }
  }
}
