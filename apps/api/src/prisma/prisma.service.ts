import type { OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { Injectable, Logger } from "@nestjs/common";
import { Prisma, PrismaClient } from "@examora/database";
import {
  GLOBAL_MODELS,
  INSTITUTE_SCOPED_MODELS,
  INSTITUTE_SHARED_MODELS,
  INSTITUTE_VIA_MODELS,
  withTenancy,
} from "@examora/tenancy";

/**
 * The one database client. Every query goes through the tenancy extension:
 * tenant tables are filtered to the caller's client (and institute, for
 * batches), new rows are tagged with it, and anything run with no context
 * fails instead of reading across clients (see @examora/tenancy).
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    super();
    // Returning from the constructor makes Nest inject the extended client.
    // Query extensions keep the PrismaClient API, so the type stays the same.
    return withTenancy(this, Prisma.dmmf.datamodel.models, {
      exclude: GLOBAL_MODELS,
      instituteScoped: INSTITUTE_SCOPED_MODELS,
      instituteShared: INSTITUTE_SHARED_MODELS,
      instituteVia: INSTITUTE_VIA_MODELS,
    });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
    this.logger.log("Connected to database");
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
