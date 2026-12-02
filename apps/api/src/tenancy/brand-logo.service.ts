import { BadRequestException, Injectable, NotFoundException, Optional } from "@nestjs/common";
// NOTE: ConfigService is constructor-injected — must stay a VALUE import, see TD-011.
import { ConfigService } from "@nestjs/config";
import type { AppConfig } from "../config/configuration";
// NOTE: injected services must stay VALUE imports, see TD-011.
import { PrismaService } from "../prisma/prisma.service";

/** Largest logo accepted, after decoding. A sidebar logo needs far less. */
export const LOGO_MAX_BYTES = 512 * 1024;

/** The image types a logo may be, told by the file's first bytes (not its name). */
function sniff(data: Buffer): "image/png" | "image/jpeg" | "image/webp" | null {
  if (data.length >= 8 && data.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")))
    return "image/png";
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff)
    return "image/jpeg";
  if (
    data.length >= 12 &&
    data.subarray(0, 4).toString("ascii") === "RIFF" &&
    data.subarray(8, 12).toString("ascii") === "WEBP"
  )
    return "image/webp";
  return null;
}

export interface LogoUpload {
  /** The image, base64 encoded (a "data:" prefix is allowed). */
  data: string;
}

/**
 * A client's uploaded logo (version 1.1, ADR-0037). The image sits in
 * `client_logos` and is served at /public/branding/logo/<clientId>; the
 * client's `logoUrl` points there with a version so browsers can cache it for
 * good. PNG, JPEG or WebP only (no SVG, which can carry script), up to 512 KB.
 */
@Injectable()
export class BrandLogoService {
  private readonly base: string;

  constructor(
    private readonly prisma: PrismaService,
    @Optional() config?: ConfigService,
  ) {
    const app = config?.get<AppConfig>("app");
    this.base = `${app?.apiPublicUrl ?? "http://localhost:3001"}/${app?.globalPrefix ?? "api/v1"}`;
  }

  /** The address logos are served from, for this client. */
  private path(clientId: string) {
    return `${this.base}/public/branding/logo/${clientId}`;
  }

  /** True when `url` is this client's uploaded logo (any version). */
  isUploaded(clientId: string, url: string | null | undefined): boolean {
    return !!url && url.split("?")[0] === this.path(clientId);
  }

  /** Stores the logo and points the client at it. Returns the new logo address. */
  async save(clientId: string, input: LogoUpload): Promise<string> {
    const b64 = input.data.replace(/^data:[^;,]*;base64,/, "").replace(/\s+/g, "");
    if (!b64 || !/^[A-Za-z0-9+/]+=*$/.test(b64)) {
      throw new BadRequestException("That file couldn't be read. Choose a PNG, JPG or WebP image");
    }
    const data = Buffer.from(b64, "base64");
    if (data.length > LOGO_MAX_BYTES) {
      throw new BadRequestException("The logo must be 512 KB or smaller");
    }
    const mimeType = sniff(data);
    if (!mimeType) {
      throw new BadRequestException("The logo must be a PNG, JPG or WebP image");
    }
    await this.prisma.clientLogo.upsert({
      where: { clientId },
      create: { clientId, mimeType, data, sizeBytes: data.length },
      update: { mimeType, data, sizeBytes: data.length },
    });
    const url = `${this.path(clientId)}?v=${Date.now().toString(36)}`;
    await this.prisma.client.update({ where: { id: clientId }, data: { logoUrl: url } });
    return url;
  }

  /** Removes the logo (uploaded or a web address); the client goes back to its short name. */
  async remove(clientId: string): Promise<void> {
    await this.prisma.clientLogo.deleteMany({ where: { clientId } });
    await this.prisma.client.update({ where: { id: clientId }, data: { logoUrl: null } });
  }

  /** After branding is saved with a different logo address, the stored image is no longer used. */
  async dropIfReplaced(clientId: string, logoUrl: string | null | undefined): Promise<void> {
    if (logoUrl === undefined || this.isUploaded(clientId, logoUrl)) return;
    await this.prisma.clientLogo.deleteMany({ where: { clientId } });
  }

  async get(clientId: string): Promise<{ mimeType: string; data: Buffer }> {
    const logo = await this.prisma.clientLogo.findUnique({
      where: { clientId },
      select: { mimeType: true, data: true },
    });
    if (!logo) throw new NotFoundException("No logo");
    return { mimeType: logo.mimeType, data: Buffer.from(logo.data) };
  }
}
