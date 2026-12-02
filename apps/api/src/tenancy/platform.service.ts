import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import * as argon2 from "argon2";
import { runAsSystem, runWithTenant } from "@examora/tenancy";
import type { Prisma } from "@examora/database";
import {
  LICENCE_MODULE_KEYS,
  type ClientCreateInput,
  type ClientDetailsInput,
  type ClientDetailView,
  type ClientSummaryView,
  type InstituteInput,
  type LicenceModuleKey,
  type LicenceUpdateInput,
  type PlanInput,
  type PlanView,
} from "@examora/types";
// NOTE: injected services must stay VALUE imports, see TD-011.
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../prisma/prisma.service";
import { BrandLogoService, type LogoUpload } from "./brand-logo.service";
import { effectiveLicence, STAFF_ROLES } from "./licence";
import { LicenceService } from "./licence.service";
import { brandingData } from "./organisation.service";
import { TenancyService, toBranding } from "./tenancy.service";

const COUNTED = { deletedAt: null, status: { not: "ARCHIVED" } } as const;
const RESERVED_SLUGS = new Set(["admin", "api", "app", "platform", "www", "examora", "owner"]);
const SLUG = /^[a-z0-9][a-z0-9-]{0,38}[a-z0-9]$/;
const DOMAIN = /^(?=.{3,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?.)+[a-z]{2,}$/;

const CLIENT_INCLUDE = {
  plan: true,
  _count: { select: { institutes: { where: { isActive: true } } } },
} as const;

type ClientRow = Prisma.ClientGetPayload<{ include: typeof CLIENT_INCLUDE }>;

const modules = (keys: string[] | undefined): LicenceModuleKey[] =>
  LICENCE_MODULE_KEYS.filter((k) => keys?.includes(k));

const date = (v: string | null | undefined): Date | null | undefined =>
  v === undefined ? undefined : v === null || v === "" ? null : new Date(v);

/**
 * The Examora owner's console (phase 2, ADR-0025): plans, clients, their
 * licences, franchisees and first admins. Works across clients on purpose,
 * so every read names its client explicitly and runs in system mode; it shows
 * head counts, never a client's students or content.
 */
@Injectable()
export class PlatformService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly licences: LicenceService,
    private readonly audit: AuditService,
    private readonly tenancy: TenancyService,
    private readonly logos: BrandLogoService,
  ) {}

  // ------------------------------------------------------------------ plans

  async plans(): Promise<PlanView[]> {
    const rows = await this.prisma.plan.findMany({
      orderBy: [{ isActive: "desc" }, { priceMonthly: "asc" }, { name: "asc" }],
      include: { _count: { select: { clients: true } } },
    });
    return rows.map((p) => ({
      id: p.id,
      code: p.code,
      name: p.name,
      description: p.description,
      priceMonthly: p.priceMonthly,
      limits: {
        institutes: p.maxInstitutes,
        staffPerInstitute: p.maxStaffPerInstitute,
        studentsPerInstitute: p.maxStudentsPerInstitute,
        messagesPerMonth: p.maxMessagesPerMonth,
      },
      modules: modules(p.modules),
      isActive: p.isActive,
      clientCount: p._count.clients,
    }));
  }

  async createPlan(actorId: string, input: PlanInput): Promise<PlanView> {
    const code = this.slug(input.code, "Plan code");
    if (await this.prisma.plan.findUnique({ where: { code } })) {
      throw new ConflictException(`A plan with code "${code}" already exists`);
    }
    const plan = await this.prisma.plan.create({
      data: { ...(this.planData(input) as Prisma.PlanCreateInput), code },
    });
    await this.record(actorId, "platform.plan_created", "Plan", plan.id, { code, name: plan.name });
    return (await this.plans()).find((p) => p.id === plan.id)!;
  }

  async updatePlan(actorId: string, id: string, input: Partial<PlanInput>): Promise<PlanView> {
    const before = await this.prisma.plan.findUnique({ where: { id } });
    if (!before) throw new NotFoundException("Plan not found");
    if (input.code !== undefined) {
      const code = this.slug(input.code, "Plan code");
      const clash = await this.prisma.plan.findUnique({ where: { code } });
      if (clash && clash.id !== id) throw new ConflictException(`Code "${code}" is taken`);
      input = { ...input, code };
    }
    await this.prisma.plan.update({ where: { id }, data: this.planData(input) });
    // Every client on this plan may have changed.
    this.licences.invalidate();
    await this.record(actorId, "platform.plan_updated", "Plan", id, input);
    return (await this.plans()).find((p) => p.id === id)!;
  }

  private planData(input: Partial<PlanInput>): Prisma.PlanUpdateInput {
    return {
      ...(input.code !== undefined ? { code: input.code } : {}),
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.description !== undefined
        ? { description: input.description?.trim() || null }
        : {}),
      ...(input.priceMonthly !== undefined ? { priceMonthly: input.priceMonthly } : {}),
      ...(input.maxInstitutes !== undefined ? { maxInstitutes: input.maxInstitutes } : {}),
      ...(input.maxStaffPerInstitute !== undefined
        ? { maxStaffPerInstitute: input.maxStaffPerInstitute }
        : {}),
      ...(input.maxStudentsPerInstitute !== undefined
        ? { maxStudentsPerInstitute: input.maxStudentsPerInstitute }
        : {}),
      ...(input.maxMessagesPerMonth !== undefined
        ? { maxMessagesPerMonth: input.maxMessagesPerMonth }
        : {}),
      ...(input.modules !== undefined ? { modules: modules(input.modules) } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    };
  }

  // ---------------------------------------------------------------- clients

  async clients(): Promise<ClientSummaryView[]> {
    const rows = await this.prisma.client.findMany({
      orderBy: { createdAt: "asc" },
      include: CLIENT_INCLUDE,
    });
    const [staff, students] = await Promise.all([
      this.headcount(STAFF_ROLES),
      this.headcount(["STUDENT"]),
    ]);
    return rows.map((c) => this.summary(c, staff.get(c.id) ?? 0, students.get(c.id) ?? 0));
  }

  async client(id: string): Promise<ClientDetailView> {
    const row = await this.prisma.client.findUnique({ where: { id }, include: CLIENT_INCLUDE });
    if (!row) throw new NotFoundException("Client not found");
    const [usage, admins] = await Promise.all([
      this.licences.usage(id),
      runAsSystem(() =>
        this.prisma.user.findMany({
          where: {
            clientId: id,
            deletedAt: null,
            roles: { some: { role: { name: "ADMINISTRATOR" } } },
          },
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            status: true,
            instituteId: true,
          },
        }),
      ),
    ]);
    const staff = usage.reduce((n, u) => n + u.staff, 0);
    const students = usage.reduce((n, u) => n + u.students, 0);
    return {
      ...this.summary(row, staff, students),
      contactPhone: row.contactPhone,
      notes: row.notes,
      statusReason: row.statusReason,
      overrides: {
        institutes: row.maxInstitutes,
        staffPerInstitute: row.maxStaffPerInstitute,
        studentsPerInstitute: row.maxStudentsPerInstitute,
        messagesPerMonth: row.maxMessagesPerMonth,
      },
      extraModules: modules(row.extraModules),
      branding: toBranding(row),
      domain: row.domain,
      instituteUsage: usage,
      admins,
    };
  }

  async createClient(actorId: string, input: ClientCreateInput): Promise<ClientDetailView> {
    const slug = this.slug(input.slug, "Client code");
    const code = this.slug(input.headOffice.code, "Head office code");
    const email = input.admin.email.trim().toLowerCase();
    const plan = await this.prisma.plan.findUnique({ where: { id: input.planId } });
    if (!plan) throw new BadRequestException("Choose a plan");
    if (await this.prisma.client.findUnique({ where: { slug } })) {
      throw new ConflictException(`The code "${slug}" is already used by another client`);
    }
    if (await runAsSystem(() => this.prisma.user.findUnique({ where: { email } }))) {
      throw new ConflictException(`${email} already has an Examora account`);
    }
    const passwordHash = await argon2.hash(input.admin.password, { type: argon2.argon2id });
    const role = await this.prisma.role.findUniqueOrThrow({ where: { name: "ADMINISTRATOR" } });

    const id = randomUUID();
    // Inside the new client's context, so its first admin is tagged with it.
    await runWithTenant(id, null, () =>
      this.prisma.$transaction(async (tx) => {
        await tx.client.create({
          data: {
            id,
            name: input.name.trim(),
            slug,
            planId: plan.id,
            licenceStartsAt: date(input.startsAt) ?? new Date(),
            licenceEndsAt: date(input.endsAt) ?? null,
            contactName: input.contactName?.trim() || null,
            contactEmail: input.contactEmail?.trim() || null,
            contactPhone: input.contactPhone?.trim() || null,
            notes: input.notes?.trim() || null,
          },
        });
        await tx.institute.create({
          data: {
            clientId: id,
            name: input.headOffice.name.trim(),
            code,
            city: input.headOffice.city?.trim() || null,
            isMain: true,
          },
        });
        await tx.user.create({
          data: {
            email,
            passwordHash,
            firstName: input.admin.firstName.trim(),
            lastName: input.admin.lastName?.trim() || null,
            // The owner vouches for this address: no verification round-trip.
            status: "ACTIVE",
            emailVerifiedAt: new Date(),
            instituteId: null,
            roles: { create: { roleId: role.id } },
          },
        });
      }),
    );
    await this.record(actorId, "platform.client_created", "Client", id, {
      name: input.name,
      slug,
      plan: plan.code,
      admin: email,
    });
    return this.client(id);
  }

  async updateClient(
    actorId: string,
    id: string,
    input: ClientDetailsInput,
  ): Promise<ClientDetailView> {
    await this.mustExist(id);
    const text = (v: string | null | undefined) =>
      v === undefined ? undefined : v?.trim() || null;
    let domain: string | null | undefined;
    if (input.domain !== undefined) {
      domain = text(input.domain)?.toLowerCase() ?? null;
      if (domain && !DOMAIN.test(domain)) {
        throw new BadRequestException("Enter a web address like learn.example.in (no https://)");
      }
      if (domain) {
        const clash = await this.prisma.client.findUnique({ where: { domain } });
        if (clash && clash.id !== id)
          throw new ConflictException(`${domain} is used by another client`);
      }
    }
    await this.prisma.client.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        contactName: text(input.contactName),
        contactEmail: text(input.contactEmail),
        contactPhone: text(input.contactPhone),
        notes: text(input.notes),
        ...brandingData(input),
        ...(domain !== undefined ? { domain } : {}),
      },
    });
    await this.logos.dropIfReplaced(id, brandingData(input).logoUrl);
    this.tenancy.forget();
    await this.record(actorId, "platform.client_updated", "Client", id, input);
    return this.client(id);
  }

  /** Uploads a client's logo for them (ADR-0037). */
  async uploadLogo(actorId: string, id: string, input: LogoUpload): Promise<ClientDetailView> {
    await this.mustExist(id);
    const logoUrl = await this.logos.save(id, input);
    this.tenancy.forget();
    await this.record(actorId, "platform.client_logo_uploaded", "Client", id, { logoUrl });
    return this.client(id);
  }

  async removeLogo(actorId: string, id: string): Promise<ClientDetailView> {
    await this.mustExist(id);
    await this.logos.remove(id);
    this.tenancy.forget();
    await this.record(actorId, "platform.client_logo_removed", "Client", id, {});
    return this.client(id);
  }

  async updateLicence(
    actorId: string,
    id: string,
    input: LicenceUpdateInput,
  ): Promise<ClientDetailView> {
    const before = await this.mustExist(id);
    if (input.planId) {
      const plan = await this.prisma.plan.findUnique({ where: { id: input.planId } });
      if (!plan) throw new BadRequestException("Choose a plan");
    }
    const starts = date(input.startsAt);
    const ends = date(input.endsAt);
    const s = starts === undefined ? before.licenceStartsAt : starts;
    const e = ends === undefined ? before.licenceEndsAt : ends;
    if (s && e && e <= s) throw new BadRequestException("The licence must end after it starts");
    await this.prisma.client.update({
      where: { id },
      data: {
        ...(input.planId !== undefined ? { planId: input.planId } : {}),
        ...(starts !== undefined ? { licenceStartsAt: starts } : {}),
        ...(ends !== undefined ? { licenceEndsAt: ends } : {}),
        ...(input.maxInstitutes !== undefined ? { maxInstitutes: input.maxInstitutes } : {}),
        ...(input.maxStaffPerInstitute !== undefined
          ? { maxStaffPerInstitute: input.maxStaffPerInstitute }
          : {}),
        ...(input.maxStudentsPerInstitute !== undefined
          ? { maxStudentsPerInstitute: input.maxStudentsPerInstitute }
          : {}),
        ...(input.maxMessagesPerMonth !== undefined
          ? { maxMessagesPerMonth: input.maxMessagesPerMonth }
          : {}),
        ...(input.extraModules !== undefined ? { extraModules: modules(input.extraModules) } : {}),
      },
    });
    this.licences.invalidate(id);
    await this.record(actorId, "platform.licence_updated", "Client", id, input);
    return this.client(id);
  }

  async setStatus(
    actorId: string,
    id: string,
    status: "ACTIVE" | "SUSPENDED",
    reason?: string,
  ): Promise<ClientDetailView> {
    await this.mustExist(id);
    await this.prisma.client.update({
      where: { id },
      data: { status, statusReason: status === "SUSPENDED" ? reason?.trim() || null : null },
    });
    this.licences.invalidate(id);
    await this.record(
      actorId,
      status === "SUSPENDED" ? "platform.client_suspended" : "platform.client_reactivated",
      "Client",
      id,
      { reason },
    );
    return this.client(id);
  }

  // ------------------------------------------------------------- institutes

  async addInstitute(actorId: string, clientId: string, input: InstituteInput) {
    await this.mustExist(clientId);
    await this.licences.assertCanAddInstitute(clientId);
    const code = this.slug(input.code, "Institute code");
    const clash = await this.prisma.institute.findFirst({ where: { clientId, code } });
    if (clash) throw new ConflictException(`This client already has an institute "${code}"`);
    const row = await this.prisma.institute.create({
      data: { clientId, name: input.name.trim(), code, city: input.city?.trim() || null },
    });
    await this.record(actorId, "platform.institute_added", "Institute", row.id, {
      clientId,
      name: row.name,
      code,
    });
    return this.client(clientId);
  }

  async updateInstitute(
    actorId: string,
    clientId: string,
    instituteId: string,
    input: Partial<InstituteInput>,
  ) {
    const row = await this.prisma.institute.findFirst({ where: { id: instituteId, clientId } });
    if (!row) throw new NotFoundException("Institute not found");
    if (input.isActive === false && row.isMain) {
      throw new BadRequestException("The head office can't be closed");
    }
    if (input.isActive === true && !row.isActive) {
      await this.licences.assertCanAddInstitute(clientId);
    }
    let code: string | undefined;
    if (input.code !== undefined) {
      code = this.slug(input.code, "Institute code");
      const clash = await this.prisma.institute.findFirst({ where: { clientId, code } });
      if (clash && clash.id !== instituteId) {
        throw new ConflictException(`This client already has an institute "${code}"`);
      }
    }
    await this.prisma.institute.update({
      where: { id: instituteId },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(code !== undefined ? { code } : {}),
        ...(input.city !== undefined ? { city: input.city?.trim() || null } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
    });
    await this.record(actorId, "platform.institute_updated", "Institute", instituteId, input);
    return this.client(clientId);
  }

  // ----------------------------------------------------------------- admins

  async addAdmin(
    actorId: string,
    clientId: string,
    input: ClientCreateInput["admin"],
  ): Promise<ClientDetailView> {
    await this.mustExist(clientId);
    const email = input.email.trim().toLowerCase();
    if (await runAsSystem(() => this.prisma.user.findUnique({ where: { email } }))) {
      throw new ConflictException(`${email} already has an Examora account`);
    }
    // Client-wide admins take a staff seat at the head office.
    await this.licences.assertSeat(clientId, null, "staff");
    const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });
    const role = await this.prisma.role.findUniqueOrThrow({ where: { name: "ADMINISTRATOR" } });
    const user = await runWithTenant(clientId, null, () =>
      this.prisma.user.create({
        data: {
          email,
          passwordHash,
          firstName: input.firstName.trim(),
          lastName: input.lastName?.trim() || null,
          status: "ACTIVE",
          emailVerifiedAt: new Date(),
          instituteId: null,
          roles: { create: { roleId: role.id } },
        },
      }),
    );
    await this.record(actorId, "platform.client_admin_added", "User", user.id, { clientId, email });
    return this.client(clientId);
  }

  // ---------------------------------------------------------------- helpers

  private summary(c: ClientRow, staff: number, students: number): ClientSummaryView {
    return {
      id: c.id,
      name: c.name,
      slug: c.slug,
      status: c.status,
      licence: effectiveLicence(c),
      institutes: c._count.institutes,
      staff,
      students,
      contactName: c.contactName,
      contactEmail: c.contactEmail,
      createdAt: c.createdAt.toISOString(),
    };
  }

  /** Seat-holding people per client. */
  private async headcount(roles: readonly string[]): Promise<Map<string, number>> {
    const rows = await runAsSystem(() =>
      this.prisma.user.groupBy({
        by: ["clientId"],
        where: {
          clientId: { not: null },
          ...COUNTED,
          roles: { some: { role: { name: { in: roles as never } } } },
        },
        _count: { _all: true },
      }),
    );
    return new Map(rows.map((r) => [r.clientId as string, r._count._all]));
  }

  private async mustExist(id: string) {
    const row = await this.prisma.client.findUnique({ where: { id } });
    if (!row) throw new NotFoundException("Client not found");
    return row;
  }

  private slug(value: string, label: string): string {
    const v = value.trim().toLowerCase();
    if (!SLUG.test(v)) {
      throw new BadRequestException(
        `${label} may use lowercase letters, numbers and hyphens (2–40 characters)`,
      );
    }
    if (label === "Client code" && RESERVED_SLUGS.has(v)) {
      throw new BadRequestException(`"${v}" is reserved; choose another code`);
    }
    return v;
  }

  private record(
    actorId: string,
    action: string,
    entityType: string,
    entityId: string,
    after: object,
  ) {
    return this.audit.record({
      actorId,
      action,
      entityType,
      entityId,
      after: after as Record<string, unknown>,
    });
  }
}
