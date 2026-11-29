import { Injectable, type NestMiddleware } from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";
import { enterRequest } from "@examora/tenancy";
import { TenancyService } from "./tenancy.service";

export const CLIENT_HEADER = "x-examora-client";

/** The host of the page that made this request (a client's own web address, if it has one). */
function originHost(req: Request): string | undefined {
  const origin = req.headers.origin ?? req.headers.referer;
  if (!origin) return undefined;
  try {
    return new URL(origin).hostname;
  } catch {
    return undefined;
  }
}

/**
 * Opens the request's tenant context. Signed-out requests run for the client
 * named in X-Examora-Client, else the client whose own web address the request
 * comes from, else the default client; JwtStrategy re-points it
 * at the signed-in person's own client before any handler runs.
 */
@Injectable()
export class TenantContextMiddleware implements NestMiddleware {
  constructor(private readonly tenancy: TenancyService) {}

  async use(req: Request, res: Response, next: NextFunction): Promise<void> {
    const header = req.headers[CLIENT_HEADER];
    const slug = Array.isArray(header) ? header[0] : header;
    let clientId: string;
    try {
      clientId = (await this.tenancy.clientForRequest(slug, originHost(req))).id;
    } catch (err) {
      next(err);
      return;
    }
    enterRequest({ kind: "tenant", clientId, instituteId: null }, () => next());
  }
}
