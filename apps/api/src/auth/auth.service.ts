import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import * as argon2 from "argon2";
import type { AuthenticatedUser, RoleName } from "@examora/types";
import type { AppConfig } from "../config/configuration";
// NOTE: constructor-injected classes must stay as VALUE imports — see TD-011.
import { PrismaService } from "../prisma/prisma.service";
import { UsersService } from "../users/users.service";
import { PermissionsService } from "../permissions/permissions.service";
import { AuditService } from "../audit/audit.service";
import { bindTenant, runAsSystem } from "@examora/tenancy";
import { TenancyService } from "../tenancy/tenancy.service";
import { LicenceService } from "../tenancy/licence.service";
import { NotificationsService } from "../notifications/notifications.service";
import type { LoginDto } from "./dto/login.dto";
import type { RegisterDto } from "./dto/register.dto";
import { expiresAtFromNow, generateOpaqueToken, hashToken } from "./refresh-token.util";

type UserWithRoles = Awaited<ReturnType<UsersService["findByEmail"]>>;

export interface IssuedTokens {
  accessToken: string;
  refreshToken: string;
  user: AuthenticatedUser;
}

export interface RequestMeta {
  userAgent?: string;
  ipAddress?: string;
  correlationId?: string;
}

export interface SessionSummary {
  id: string;
  userAgent: string | null;
  ipAddress: string | null;
  createdAt: Date;
  expiresAt: Date;
  isCurrent: boolean;
}

const EMAIL_VERIFICATION_EXPIRY = "24h";
const PASSWORD_RESET_EXPIRY = "1h";

/**
 * How long a just-rotated refresh token still works (ADR-0039): long enough for
 * a second tab that refreshed at the same moment, or a reload that lost the
 * response, but only while the session that replaced it is still live.
 */
export const ROTATION_GRACE_MS = 30_000;

/**
 * Sprint 1 authentication service (ADR-0006, ADR-0009, ADR-0010).
 * - Refresh rotates the token on every use (closes TD-008).
 * - Self-registration always assigns the STUDENT role; mentor/reviewer/admin
 *   accounts are provisioned by an administrator via /admin/users.
 * - Every sensitive action is audited (SEC-13 §7).
 */
@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly usersService: UsersService,
    private readonly permissionsService: PermissionsService,
    private readonly auditService: AuditService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly notificationsService: NotificationsService,
    private readonly tenancy: TenancyService,
    private readonly licences: LicenceService,
  ) {}

  /**
   * Finds an account across every client (emails are unique platform-wide),
   * then points the rest of this request at that account's client.
   */
  private async findAccount<T extends { clientId: string | null; instituteId: string | null }>(
    lookup: () => Promise<T | null>,
  ): Promise<T | null> {
    const user = await runAsSystem(lookup);
    if (user) bindTenant(this.tenancy.contextFor(user));
    return user;
  }

  /** Same, starting from a user id (refresh / verification / reset tokens). */
  private bindAccountById(userId: string) {
    return this.findAccount(() => this.usersService.findByIdWithRoles(userId));
  }

  async register(dto: RegisterDto, meta: RequestMeta): Promise<IssuedTokens> {
    // Emails are unique across all clients; the new account joins the client
    // this request is for (X-Examora-Client or the default).
    const existing = await runAsSystem(() => this.usersService.findByEmail(dto.email));
    if (existing) {
      throw new ConflictException("An account with this email already exists");
    }

    const passwordHash = await argon2.hash(dto.password, { type: argon2.argon2id });

    const user = await this.usersService.createWithDefaultRole({
      email: dto.email,
      passwordHash,
      firstName: dto.firstName,
      lastName: dto.lastName,
      defaultRole: "STUDENT",
      consentVersion: dto.consentVersion,
      consentChannel: "web",
    });

    await this.prisma.consentRecord.create({
      data: {
        userId: user.id,
        type: "TERMS_OF_SERVICE",
        version: dto.consentVersion,
        channel: "web",
        granted: true,
      },
    });

    await this.sendEmailVerification(user.id);

    await this.auditService.record({
      actorId: user.id,
      action: "auth.registered",
      entityType: "User",
      entityId: user.id,
      after: { email: user.email, roles: ["STUDENT"] },
      ipAddress: meta.ipAddress,
      correlationId: meta.correlationId,
    });

    return this.issueTokens(user, meta);
  }

  async login(dto: LoginDto, meta: RequestMeta): Promise<IssuedTokens> {
    const user = await this.findAccount(() => this.usersService.findByEmail(dto.email));

    // Constant error message regardless of which check fails, so responses
    // never confirm whether an email is registered (FR-AUTH-01 acceptance criterion).
    if (!user || !user.passwordHash) {
      await this.auditService.record({
        actorId: null,
        action: "auth.login_failed",
        entityType: "User",
        after: { email: dto.email, reason: "no_such_account_or_password" },
        ipAddress: meta.ipAddress,
        correlationId: meta.correlationId,
      });
      throw new UnauthorizedException("Invalid email or password");
    }

    const passwordValid = await argon2.verify(user.passwordHash, dto.password);
    if (!passwordValid) {
      await this.auditService.record({
        actorId: user.id,
        action: "auth.login_failed",
        entityType: "User",
        entityId: user.id,
        after: { reason: "bad_password" },
        ipAddress: meta.ipAddress,
        correlationId: meta.correlationId,
      });
      throw new UnauthorizedException("Invalid email or password");
    }

    // Credentials are correct at this point, so telling the account owner
    // their own account is suspended/archived doesn't leak anything they
    // don't already know (ADMIN-08 §5 "User Suspension & Reactivation").
    if (user.status === "SUSPENDED" || user.status === "ARCHIVED") {
      await this.auditService.record({
        actorId: user.id,
        action: "auth.login_failed",
        entityType: "User",
        entityId: user.id,
        after: { reason: "account_status", status: user.status },
        ipAddress: meta.ipAddress,
        correlationId: meta.correlationId,
      });
      throw new UnauthorizedException(`Account is ${user.status.toLowerCase()}`);
    }

    await this.auditService.record({
      actorId: user.id,
      action: "auth.login",
      entityType: "User",
      entityId: user.id,
      ipAddress: meta.ipAddress,
      correlationId: meta.correlationId,
    });

    await this.maybeAlertNewDevice(user.id, meta);

    return this.issueTokens(user, meta);
  }

  /**
   * Best-effort "new device" security alert (ADR-0019) — a minimal heuristic:
   * an unrecognized user-agent for this user is treated as a new device. No
   * IP-geolocation or full device-fingerprinting exists yet (see TD-041).
   */
  private async maybeAlertNewDevice(userId: string, meta: RequestMeta): Promise<void> {
    if (!meta.userAgent) {
      return;
    }
    const knownDevice = await this.prisma.refreshToken.findFirst({
      where: { userId, userAgent: meta.userAgent },
    });
    if (knownDevice) {
      return;
    }
    await this.notificationsService.enqueue({
      userId,
      eventType: "auth.security_alert",
      category: "account_security",
      title: "New sign-in to your account",
      body: `We noticed a new sign-in to your Examora account${
        meta.ipAddress ? ` from ${meta.ipAddress}` : ""
      }. If this wasn't you, reset your password immediately.`,
      channels: ["EMAIL"],
      isTransactional: true,
    });
  }

  /** Rotates the refresh token on every use — old token is revoked immediately (closes TD-008). */
  async refresh(refreshTokenPlain: string, meta: RequestMeta): Promise<IssuedTokens> {
    const tokenHash = hashToken(refreshTokenPlain);
    const stored = await this.prisma.refreshToken.findUnique({ where: { tokenHash } });

    if (!stored || stored.expiresAt < new Date()) {
      throw new UnauthorizedException("Invalid or expired refresh token");
    }
    if (stored.revokedAt && !(await this.inRotationGrace(stored))) {
      throw new UnauthorizedException("Invalid or expired refresh token");
    }

    const user = await this.bindAccountById(stored.userId);
    if (!user || user.status === "SUSPENDED" || user.status === "ARCHIVED") {
      throw new UnauthorizedException("Invalid or expired refresh token");
    }

    const session = await this.issueSession(user, meta);
    // Rotate: only the first refresh with this token marks it replaced; one
    // that raced it (or came back within the grace) leaves that record alone.
    await this.prisma.refreshToken.updateMany({
      where: { id: stored.id, revokedAt: null },
      data: { revokedAt: new Date(), replacedById: session.sessionId },
    });
    return session.tokens;
  }

  /**
   * A rotated token is accepted again only briefly, and only while the session
   * that replaced it is live: signing out, a password change or revoking that
   * device ends the session for good.
   */
  private async inRotationGrace(stored: {
    revokedAt: Date | null;
    replacedById: string | null;
  }): Promise<boolean> {
    if (!stored.revokedAt || !stored.replacedById) return false;
    if (Date.now() - stored.revokedAt.getTime() > ROTATION_GRACE_MS) return false;
    const successor = await this.prisma.refreshToken.findUnique({
      where: { id: stored.replacedById },
      select: { revokedAt: true, expiresAt: true },
    });
    return !!successor && !successor.revokedAt && successor.expiresAt > new Date();
  }

  async logout(refreshTokenPlain: string, meta: RequestMeta): Promise<void> {
    const tokenHash = hashToken(refreshTokenPlain);
    const stored = await this.prisma.refreshToken.findUnique({ where: { tokenHash } });
    if (!stored || stored.revokedAt) {
      return;
    }

    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    await this.bindAccountById(stored.userId);
    await this.auditService.record({
      actorId: stored.userId,
      action: "auth.logout",
      entityType: "User",
      entityId: stored.userId,
      ipAddress: meta.ipAddress,
      correlationId: meta.correlationId,
    });
  }

  async me(userId: string): Promise<AuthenticatedUser> {
    const user = await this.usersService.findByIdWithRoles(userId);
    if (!user) {
      throw new UnauthorizedException();
    }
    return this.toAuthenticatedUser(user);
  }

  // ---------------------------------------------------------------------
  // Email verification
  // ---------------------------------------------------------------------

  async sendEmailVerification(userId: string): Promise<void> {
    const token = generateOpaqueToken();
    await this.prisma.verificationToken.create({
      data: {
        userId,
        tokenHash: hashToken(token),
        type: "EMAIL_VERIFICATION",
        expiresAt: expiresAtFromNow(EMAIL_VERIFICATION_EXPIRY),
      },
    });

    await this.notificationsService.enqueue({
      userId,
      eventType: "auth.email_verification",
      category: "account_security",
      title: "Verify your Examora account",
      body: `Welcome to Examora. Verify your email using this token: ${token}`,
      data: { token },
      channels: ["EMAIL"],
      isTransactional: true,
    });
  }

  async resendVerification(email: string): Promise<void> {
    const user = await this.findAccount(() => this.usersService.findByEmail(email));
    // Always resolve silently — never confirm whether an email is registered.
    if (!user || user.emailVerifiedAt) {
      return;
    }

    await this.prisma.verificationToken.updateMany({
      where: { userId: user.id, type: "EMAIL_VERIFICATION", usedAt: null },
      data: { usedAt: new Date() },
    });

    await this.sendEmailVerification(user.id);
  }

  async verifyEmail(tokenPlain: string, meta: RequestMeta): Promise<void> {
    const tokenHash = hashToken(tokenPlain);
    const stored = await this.prisma.verificationToken.findUnique({ where: { tokenHash } });

    if (
      !stored ||
      stored.type !== "EMAIL_VERIFICATION" ||
      stored.usedAt ||
      stored.expiresAt < new Date()
    ) {
      throw new BadRequestException("Invalid or expired verification token");
    }

    await this.bindAccountById(stored.userId);
    await this.prisma.verificationToken.update({
      where: { id: stored.id },
      data: { usedAt: new Date() },
    });

    await this.usersService.markEmailVerified(stored.userId);

    await this.auditService.record({
      actorId: stored.userId,
      action: "auth.email_verified",
      entityType: "User",
      entityId: stored.userId,
      ipAddress: meta.ipAddress,
      correlationId: meta.correlationId,
    });
  }

  // ---------------------------------------------------------------------
  // Forgot / reset password
  // ---------------------------------------------------------------------

  async forgotPassword(email: string, meta: RequestMeta): Promise<void> {
    const user = await this.findAccount(() => this.usersService.findByEmail(email));
    // Always resolve silently regardless of whether the account exists
    // (FR-AUTH-01 acceptance criterion: no account-enumerating responses).
    if (!user) {
      return;
    }

    const token = generateOpaqueToken();
    await this.prisma.verificationToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(token),
        type: "PASSWORD_RESET",
        expiresAt: expiresAtFromNow(PASSWORD_RESET_EXPIRY),
      },
    });

    await this.notificationsService.enqueue({
      userId: user.id,
      eventType: "auth.password_reset",
      category: "account_security",
      title: "Reset your Examora password",
      body: `Reset your password using this token: ${token}. It expires in 1 hour.`,
      data: { token },
      channels: ["EMAIL"],
      isTransactional: true,
    });

    await this.auditService.record({
      actorId: user.id,
      action: "auth.password_reset_requested",
      entityType: "User",
      entityId: user.id,
      ipAddress: meta.ipAddress,
      correlationId: meta.correlationId,
    });
  }

  async resetPassword(tokenPlain: string, newPassword: string, meta: RequestMeta): Promise<void> {
    const tokenHash = hashToken(tokenPlain);
    const stored = await this.prisma.verificationToken.findUnique({ where: { tokenHash } });

    if (
      !stored ||
      stored.type !== "PASSWORD_RESET" ||
      stored.usedAt ||
      stored.expiresAt < new Date()
    ) {
      throw new BadRequestException("Invalid or expired reset token");
    }

    const passwordHash = await argon2.hash(newPassword, { type: argon2.argon2id });

    await this.bindAccountById(stored.userId);
    await this.prisma.$transaction([
      this.prisma.verificationToken.update({
        where: { id: stored.id },
        data: { usedAt: new Date() },
      }),
      this.prisma.user.update({
        where: { id: stored.userId },
        data: { passwordHash },
      }),
      // Invalidate every existing session — a password reset must not leave
      // old sessions (possibly the attacker's, possibly stale) usable.
      this.prisma.refreshToken.updateMany({
        where: { userId: stored.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    await this.auditService.record({
      actorId: stored.userId,
      action: "auth.password_reset_completed",
      entityType: "User",
      entityId: stored.userId,
      ipAddress: meta.ipAddress,
      correlationId: meta.correlationId,
    });
  }

  /**
   * Signed-in password change. Checks the current password (when the account
   * has one), then signs out every other session but keeps this one.
   */
  async changePassword(
    userId: string,
    currentPassword: string | undefined,
    newPassword: string,
    meta: RequestMeta,
    keepRefreshTokenPlain?: string,
  ): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException();
    if (user.passwordHash) {
      if (!currentPassword || !(await argon2.verify(user.passwordHash, currentPassword))) {
        throw new BadRequestException("Your current password is not correct");
      }
      if (await argon2.verify(user.passwordHash, newPassword)) {
        throw new BadRequestException("Choose a password you have not used here before");
      }
    }
    const passwordHash = await argon2.hash(newPassword, { type: argon2.argon2id });
    const keepHash = keepRefreshTokenPlain ? hashToken(keepRefreshTokenPlain) : undefined;
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: userId }, data: { passwordHash } }),
      this.prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null, ...(keepHash ? { tokenHash: { not: keepHash } } : {}) },
        data: { revokedAt: new Date() },
      }),
    ]);
    await this.auditService.record({
      actorId: userId,
      action: "auth.password_changed",
      entityType: "User",
      entityId: userId,
      ipAddress: meta.ipAddress,
      correlationId: meta.correlationId,
    });
  }

  // ---------------------------------------------------------------------
  // Session management
  // ---------------------------------------------------------------------

  async listSessions(userId: string, currentRefreshTokenPlain?: string): Promise<SessionSummary[]> {
    const currentHash = currentRefreshTokenPlain ? hashToken(currentRefreshTokenPlain) : undefined;

    const sessions = await this.prisma.refreshToken.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
    });

    return sessions.map((session) => ({
      id: session.id,
      userAgent: session.userAgent,
      ipAddress: session.ipAddress,
      createdAt: session.createdAt,
      expiresAt: session.expiresAt,
      isCurrent: currentHash !== undefined && session.tokenHash === currentHash,
    }));
  }

  async revokeSession(userId: string, sessionId: string, meta: RequestMeta): Promise<void> {
    const session = await this.prisma.refreshToken.findUnique({ where: { id: sessionId } });
    if (!session || session.userId !== userId) {
      throw new UnauthorizedException("Session not found");
    }

    await this.prisma.refreshToken.update({
      where: { id: sessionId },
      data: { revokedAt: new Date() },
    });

    await this.auditService.record({
      actorId: userId,
      action: "auth.session_revoked",
      entityType: "RefreshToken",
      entityId: sessionId,
      ipAddress: meta.ipAddress,
      correlationId: meta.correlationId,
    });
  }

  async revokeAllSessions(
    userId: string,
    meta: RequestMeta,
    exceptTokenPlain?: string,
  ): Promise<void> {
    const exceptHash = exceptTokenPlain ? hashToken(exceptTokenPlain) : undefined;

    await this.prisma.refreshToken.updateMany({
      where: {
        userId,
        revokedAt: null,
        ...(exceptHash ? { tokenHash: { not: exceptHash } } : {}),
      },
      data: { revokedAt: new Date() },
    });

    await this.auditService.record({
      actorId: userId,
      action: "auth.all_sessions_revoked",
      entityType: "User",
      entityId: userId,
      ipAddress: meta.ipAddress,
      correlationId: meta.correlationId,
    });
  }

  // ---------------------------------------------------------------------
  // OAuth (Google)
  // ---------------------------------------------------------------------

  async loginWithOAuth(
    params: {
      provider: string;
      providerUserId: string;
      email: string;
      firstName?: string;
      lastName?: string;
    },
    meta: RequestMeta,
  ): Promise<IssuedTokens> {
    let user = await this.findAccount(() =>
      this.usersService.findByOAuthAccount(params.provider, params.providerUserId),
    );

    if (!user) {
      const existingByEmail = await this.findAccount(() =>
        this.usersService.findByEmail(params.email),
      );

      if (existingByEmail) {
        await this.usersService.linkOAuthAccount(
          existingByEmail.id,
          params.provider,
          params.providerUserId,
        );
        user = await this.usersService.findByIdWithRoles(existingByEmail.id);
      } else {
        user = await this.usersService.createFromOAuth({
          email: params.email,
          firstName: params.firstName,
          lastName: params.lastName,
          provider: params.provider,
          providerUserId: params.providerUserId,
          defaultRole: "STUDENT",
        });
      }
    }

    if (!user) {
      throw new UnauthorizedException("Unable to authenticate with provider");
    }

    await this.auditService.record({
      actorId: user.id,
      action: "auth.oauth_login",
      entityType: "User",
      entityId: user.id,
      after: { provider: params.provider },
      ipAddress: meta.ipAddress,
      correlationId: meta.correlationId,
    });

    return this.issueTokens(user, meta);
  }

  // ---------------------------------------------------------------------
  // Internals
  // ---------------------------------------------------------------------

  private async issueTokens(
    user: NonNullable<UserWithRoles>,
    meta: RequestMeta,
  ): Promise<IssuedTokens> {
    return (await this.issueSession(user, meta)).tokens;
  }

  /** Issues tokens and says which refresh-token row (session) backs them. */
  private async issueSession(
    user: NonNullable<UserWithRoles>,
    meta: RequestMeta,
  ): Promise<{ tokens: IssuedTokens; sessionId: string }> {
    const { auth } = this.configService.getOrThrow<AppConfig>("app");

    // No sessions for a client whose licence is suspended, expired or not yet
    // started (login, refresh, sign-up and OAuth all come through here).
    if (user.clientId) await this.licences.assertActive(user.clientId);

    const accessToken = await this.signAccessToken(user);
    const refreshToken = generateOpaqueToken();

    const row = await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(refreshToken),
        userAgent: meta.userAgent,
        ipAddress: meta.ipAddress,
        expiresAt: expiresAtFromNow(auth.refreshExpiresIn),
      },
      select: { id: true },
    });

    return {
      tokens: { accessToken, refreshToken, user: await this.toAuthenticatedUser(user) },
      sessionId: row.id,
    };
  }

  private async signAccessToken(user: NonNullable<UserWithRoles>): Promise<string> {
    const { auth } = this.configService.getOrThrow<AppConfig>("app");
    const roles = user.roles.map((userRole) => userRole.role.name) as RoleName[];

    return this.jwtService.sign(
      // cid / iid: whose data this token may see (see JwtStrategy).
      { sub: user.id, email: user.email, roles, cid: user.clientId, iid: user.instituteId },
      { secret: auth.accessSecret, expiresIn: auth.accessExpiresIn },
    );
  }

  private async toAuthenticatedUser(user: NonNullable<UserWithRoles>): Promise<AuthenticatedUser> {
    const roles = user.roles.map((userRole) => userRole.role.name) as RoleName[];
    const permissions = await this.permissionsService.getPermissionsForRoles(roles);

    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      status: user.status,
      emailVerified: user.emailVerifiedAt !== null,
      roles,
      permissions,
      ...(await this.tenancy.describe(user.clientId, user.instituteId)),
    };
  }
}
