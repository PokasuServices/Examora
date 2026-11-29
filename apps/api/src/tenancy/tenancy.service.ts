import { Injectable, NotFoundException, Optional } from "@nestjs/common";
// NOTE: ConfigService is constructor-injected — must stay a VALUE import, see TD-011.
import { ConfigService } from "@nestjs/config";
import type { TenantContext } from "@examora/tenancy";
import {
  BRAND_COLOR_KEYS,
  LICENCE_MODULE_KEYS,
  type BrandColorKey,
  type ClientBranding,
} from "@examora/types";

/** Stored branding columns → what the apps get (unknown colour keys are dropped). */
export function toBranding(c: {
  slug: string;
  name: string;
  shortName: string | null;
  brandColor: string | null;
  logoUrl: string | null;
}): ClientBranding {
  return {
    slug: c.slug,
    name: c.name,
    shortName: c.shortName,
    brandColor: BRAND_COLOR_KEYS.includes(c.brandColor as BrandColorKey)
      ? (c.brandColor as BrandColorKey)
      : null,
    logoUrl: c.logoUrl,
  };
}
import type { AppConfig } from "../config/configuration";
import { PrismaService } from "../prisma/prisma.service";

const CACHE_MS = 30_000;

interface ClientRow {
  id: string;
  name: string;
  slug: string;
  status: "ACTIVE" | "SUSPENDED";
}

/** Looks up clients and institutes (global tables) and builds request contexts. */
@Injectable()
export class TenancyService {
  private readonly bySlug = new Map<string, { at: number; row: ClientRow | null }>();
  private readonly byDomain = new Map<string, { at: number; row: ClientRow | null }>();
  private readonly mainInstitute = new Map<string, { at: number; id: string | null }>();

  constructor(
    private readonly prisma: PrismaService,
    // Optional so slim test modules can provide TenancyService on its own.
    @Optional() private readonly config?: ConfigService,
  ) {}

  /**
   * The client a signed-out request belongs to: the one its X-Examora-Client
   * header names, else the one whose own web address it comes from, else the
   * default client.
   */
  async clientForRequest(headerSlug: string | undefined, originHost?: string): Promise<ClientRow> {
    const slug = headerSlug?.trim().toLowerCase();
    if (slug) {
      const row = await this.clientBySlug(slug);
      if (!row) throw new NotFoundException(`Unknown institute "${slug}"`);
      return row;
    }
    const byDomain = originHost ? await this.clientByDomain(originHost) : null;
    if (byDomain) return byDomain;
    const fallback = this.defaultSlug();
    const row = await this.clientBySlug(fallback);
    if (!row) throw new NotFoundException(`Unknown institute "${fallback}"`);
    return row;
  }

  /** The client whose own web address this is (host only, lower case). */
  async clientByDomain(host: string): Promise<ClientRow | null> {
    const key = host.trim().toLowerCase();
    const hit = this.byDomain.get(key);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.row;
    const row = await this.prisma.client.findUnique({
      where: { domain: key },
      select: { id: true, name: true, slug: true, status: true },
    });
    this.byDomain.set(key, { at: Date.now(), row });
    return row;
  }

  /** Call after a client's slug, domain or branding changes. */
  forget(): void {
    this.bySlug.clear();
    this.byDomain.clear();
  }

  /** What a client looks like, for its website (signed-out visitors). */
  async branding(clientId: string): Promise<ClientBranding> {
    const c = await this.prisma.client.findUniqueOrThrow({
      where: { id: clientId },
      select: { slug: true, name: true, shortName: true, brandColor: true, logoUrl: true },
    });
    return toBranding(c);
  }

  async clientBySlug(slug: string): Promise<ClientRow | null> {
    const hit = this.bySlug.get(slug);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.row;
    const row = await this.prisma.client.findUnique({
      where: { slug },
      select: { id: true, name: true, slug: true, status: true },
    });
    this.bySlug.set(slug, { at: Date.now(), row });
    return row;
  }

  /** The client's head office, where new people land until they are moved. */
  async mainInstituteId(clientId: string): Promise<string | null> {
    const hit = this.mainInstitute.get(clientId);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.id;
    const row = await this.prisma.institute.findFirst({
      where: { clientId, isActive: true },
      orderBy: [{ isMain: "desc" }, { createdAt: "asc" }],
      select: { id: true },
    });
    this.mainInstitute.set(clientId, { at: Date.now(), id: row?.id ?? null });
    return row?.id ?? null;
  }

  /** The context a signed-in person's requests run in. */
  contextFor(user: { clientId: string | null; instituteId: string | null }): TenantContext {
    // No client = the platform owner: client tables are closed to them.
    if (!user.clientId) return { kind: "platform" };
    return { kind: "tenant", clientId: user.clientId, instituteId: user.instituteId };
  }

  /** Names for the header: which client / institute the person is in. */
  async describe(clientId: string | null, instituteId: string | null) {
    const [client, institute] = await Promise.all([
      clientId
        ? this.prisma.client.findUnique({
            where: { id: clientId },
            select: {
              id: true,
              name: true,
              slug: true,
              extraModules: true,
              shortName: true,
              brandColor: true,
              logoUrl: true,
              licenceEndsAt: true,
              plan: { select: { modules: true } },
            },
          })
        : null,
      instituteId
        ? this.prisma.institute.findUnique({
            where: { id: instituteId },
            select: { id: true, name: true, code: true, isMain: true },
          })
        : null,
    ]);
    return {
      client: client && {
        id: client.id,
        // What the menus may show; LicenceGuard is what actually enforces it.
        modules: LICENCE_MODULE_KEYS.filter(
          (k) => client.extraModules.includes(k) || !!client.plan?.modules.includes(k),
        ),
        ...toBranding(client),
        licenceEndsAt: client.licenceEndsAt?.toISOString() ?? null,
      },
      institute,
    };
  }

  private defaultSlug(): string {
    return (
      this.config?.get<AppConfig>("app")?.tenancy.defaultClientSlug ??
      process.env.DEFAULT_CLIENT_SLUG ??
      "demo"
    );
  }
}
