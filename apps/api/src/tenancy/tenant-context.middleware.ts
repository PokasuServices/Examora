import { Injectable, type NestMiddleware } from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";
import { enterRequest } from "@examora/tenancy";
import { TenancyService } from "./tenancy.service";

export const CLIENT_HEADER = "x-examora-client";

/**
 * Opens the request's tenant context. Signed-out requests run for the client
 * named in X-Examora-Client (or the default client); JwtStrategy re-points it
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
      clientId = (await this.tenancy.clientForRequest(slug)).id;
    } catch (err) {
      next(err);
      return;
    }
    enterRequest({ kind: "tenant", clientId, instituteId: null }, () => next());
  }
}
