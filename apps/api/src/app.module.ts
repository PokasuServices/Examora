import type { MiddlewareConsumer, NestModule } from "@nestjs/common";
import { Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from "@nestjs/core";
import { ConfigModule } from "@nestjs/config";
import { BullModule } from "@nestjs/bullmq";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import type Redis from "ioredis";
import { LoggerModule } from "nestjs-pino";
import { generateCorrelationId } from "@examora/utils";
import configuration from "./config/configuration";
import { validateEnv } from "./config/env.validation";
import { AllExceptionsFilter } from "./common/filters/http-exception.filter";
import { ResponseInterceptor } from "./common/interceptors/response.interceptor";
import { MentorAuditInterceptor } from "./common/interceptors/mentor-audit.interceptor";
import { CorrelationIdMiddleware } from "./common/middleware/correlation-id.middleware";
import { JwtAuthGuard } from "./common/guards/jwt-auth.guard";
import { RolesGuard } from "./common/guards/roles.guard";
import { PermissionsGuard } from "./common/guards/permissions.guard";
import { THROTTLER_OPTIONS } from "./common/rate-limit.config";
import { PrismaModule } from "./prisma/prisma.module";
import { TenancyModule } from "./tenancy/tenancy.module";
import { CentreModule } from "./centre/centre.module";
import { FeesModule } from "./fees/fees.module";
import { PtmModule } from "./ptm/ptm.module";
import { ParentsModule } from "./parents/parents.module";
import { MessagingModule } from "./messaging/messaging.module";
import { FamilyModule } from "./family/family.module";
import { LicenceGuard } from "./tenancy/licence.guard";
import { TenantContextMiddleware } from "./tenancy/tenant-context.middleware";
import { RedisModule } from "./redis/redis.module";
import { BULLMQ_REDIS_CLIENT } from "./redis/redis.constants";
import { StorageModule } from "./storage/storage.module";
import { MalwareScanModule } from "./malware-scan/malware-scan.module";
import { HealthModule } from "./health/health.module";
import { NotificationModule } from "./notifications/notification.module";
import { AuditModule } from "./audit/audit.module";
import { PermissionsModule } from "./permissions/permissions.module";
import { AuthModule } from "./auth/auth.module";
import { UsersModule } from "./users/users.module";
import { AdminModule } from "./admin/admin.module";
import { ContentModule } from "./content/content.module";
import { LearningModule } from "./learning/learning.module";
import { AssessmentModule } from "./assessment/assessment.module";
import { AssignmentsModule } from "./assignments/assignments.module";
import { MentoringModule } from "./mentoring/mentoring.module";
import { CommunityModule } from "./community/community.module";
import { EnrollmentModule } from "./enrollment/enrollment.module";
import { CommerceModule } from "./commerce/commerce.module";
import { AnalyticsModule } from "./analytics/analytics.module";
import { RecommendationsModule } from "./recommendations/recommendations.module";
import { CmsModule } from "./cms/cms.module";
import { GamificationModule } from "./gamification/gamification.module";
import { StudentLearnModule } from "./student-learn/student-learn.module";
import { StudyMediaModule } from "./study-media/study-media.module";
import { StudentProfileModule } from "./student-profile/student-profile.module";
import { CollegesModule } from "./colleges/colleges.module";
import { DailyQuizModule } from "./daily-quiz/daily-quiz.module";
import { SketchesModule } from "./sketches/sketches.module";
import { QuestionFeedbackModule } from "./question-feedback/question-feedback.module";
import { StudentDashboardsModule } from "./student-dashboards/student-dashboards.module";
import { DeletionRequestsModule } from "./deletion-requests/deletion-requests.module";
import { HomeModule } from "./home/home.module";
import { PracticeModule } from "./practice/practice.module";
import { StaffModule } from "./staff/staff.module";
import { MentorDeskModule } from "./mentor-desk/mentor-desk.module";
import { StaffScopeGuard } from "./staff/staff-scope.guard";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      // The monorepo has exactly one source of truth for local config — the
      // root .env (see README "Getting Started", both Docker and native
      // modes). Previously also checked apps/api/.env first: since .env is
      // gitignored with no path prefix, a stray local file there (created by
      // hand, or left over from anything that ever wrote one) would silently
      // shadow the root .env with no error and no obvious symptom beyond
      // "the app doesn't seem to be using the values I just set."
      envFilePath: "../../.env",
      load: [configuration],
      validate: validateEnv,
    }),
    LoggerModule.forRoot({
      pinoHttp: {
        level: process.env.LOG_LEVEL ?? "info",
        transport:
          process.env.NODE_ENV === "production"
            ? undefined
            : { target: "pino-pretty", options: { singleLine: true } },
        genReqId: (req): string => {
          const header = req.headers["x-correlation-id"];
          if (typeof header === "string" && header.length > 0) return header;
          if (Array.isArray(header) && header.length > 0) return header[0]!;
          return generateCorrelationId();
        },
        redact: ["req.headers.authorization", "req.headers.cookie"],
      },
    }),
    // Reuses RedisModule's BULLMQ_REDIS_CLIENT (maxRetriesPerRequest: null,
    // required by BullMQ — incompatible with REDIS_CLIENT's settings) so the
    // connection has a single owner with a proper shutdown hook
    // (RedisShutdownService). An inline `new Redis(...)` here would create an
    // untracked connection that never closes, leaving Jest/the process
    // hanging after app.close().
    BullModule.forRootAsync({
      inject: [BULLMQ_REDIS_CLIENT],
      useFactory: (bullmqRedis: Redis) => ({ connection: bullmqRedis }),
    }),
    ThrottlerModule.forRoot(THROTTLER_OPTIONS),
    PrismaModule,
    TenancyModule,
    CentreModule,
    FeesModule,
    PtmModule,
    ParentsModule,
    MessagingModule,
    FamilyModule,
    RedisModule,
    StorageModule,
    MalwareScanModule,
    NotificationModule,
    AuditModule,
    PermissionsModule,
    HealthModule,
    AuthModule,
    UsersModule,
    AdminModule,
    ContentModule,
    LearningModule,
    AssessmentModule,
    AssignmentsModule,
    MentoringModule,
    CommunityModule,
    EnrollmentModule,
    CommerceModule,
    AnalyticsModule,
    RecommendationsModule,
    CmsModule,
    GamificationModule,
    StudentLearnModule,
    StudyMediaModule,
    StudentProfileModule,
    CollegesModule,
    DailyQuizModule,
    SketchesModule,
    QuestionFeedbackModule,
    StudentDashboardsModule,
    StaffModule,
    MentorDeskModule,
    DeletionRequestsModule,
    HomeModule,
    PracticeModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
    { provide: APP_INTERCEPTOR, useClass: MentorAuditInterceptor },
    // Throttler runs first (before auth) so brute-force/scraping is capped
    // regardless of whether the target endpoint is @Public() or gated.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    // Suspended/expired clients and unlicensed modules (ADR-0025). After auth,
    // so the request is bound to the caller's client.
    { provide: APP_GUARD, useClass: LicenceGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    // Mentors only see their own batches, courses and students (@Scoped).
    { provide: APP_GUARD, useClass: StaffScopeGuard },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(CorrelationIdMiddleware, TenantContextMiddleware).forRoutes("*");
  }
}
