import { DEMO_CLIENT_ID, setTenantFallback } from "@examora/tenancy";

/**
 * Tests create fixtures straight through PrismaService, outside any request.
 * Those run as the demo client. HTTP requests in e2e tests still open their
 * own context (TenantContextMiddleware), so this never masks a missing one
 * inside the app.
 */
setTenantFallback({ kind: "tenant", clientId: DEMO_CLIENT_ID, instituteId: null });
