import { Injectable, UnauthorizedException } from "@nestjs/common";
// NOTE: ConfigService is constructor-injected — must stay a VALUE import, see TD-011.
import { ConfigService } from "@nestjs/config";
import { PassportStrategy } from "@nestjs/passport";
import { ExtractJwt, Strategy } from "passport-jwt";
import { bindTenant } from "@examora/tenancy";
import type { AppConfig } from "../../config/configuration";
import { TenancyService } from "../../tenancy/tenancy.service";
import type { RequestUser } from "../types/request-user";

interface AccessTokenPayload {
  sub: string;
  email: string;
  roles: RequestUser["roles"];
  /** Client id (null = platform owner). Missing on tokens issued before tenancy. */
  cid?: string | null;
  /** Institute id, or null for client-wide staff. */
  iid?: string | null;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, "jwt") {
  constructor(
    configService: ConfigService,
    private readonly tenancy: TenancyService,
  ) {
    const { auth } = configService.getOrThrow<AppConfig>("app");
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: auth.accessSecret,
    });
  }

  validate(payload: AccessTokenPayload): RequestUser {
    // Tokens from before tenancy don't say whose data they may see: make the
    // client refresh (the refresh issues a token with the client in it).
    if (payload.cid === undefined) throw new UnauthorizedException("Please sign in again");
    const user: RequestUser = {
      id: payload.sub,
      email: payload.email,
      roles: payload.roles,
      clientId: payload.cid,
      instituteId: payload.iid ?? null,
    };
    // From here on, this request reads and writes only this person's client.
    bindTenant(this.tenancy.contextFor(user));
    return user;
  }
}
