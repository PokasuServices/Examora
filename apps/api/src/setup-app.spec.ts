import type { INestApplication } from "@nestjs/common";
import { configureApp } from "./setup-app";

function fakeApp(appConfig: Record<string, unknown>): INestApplication {
  return {
    // ConfigService and TenancyService (a client with its own web address).
    get: () => ({
      getOrThrow: () => appConfig,
      clientByDomain: async (host: string) => (host === "learn.vds.in" ? { id: "vds" } : null),
    }),
    use: jest.fn(),
    enableCors: jest.fn(),
    setGlobalPrefix: jest.fn(),
    useGlobalPipes: jest.fn(),
  } as unknown as INestApplication;
}

describe("configureApp", () => {
  it("refuses to boot in production with no CORS_ORIGINS configured (fail fast, not fail open)", () => {
    const app = fakeApp({ globalPrefix: "api/v1", corsOrigins: [], nodeEnv: "production" });
    expect(() => configureApp(app)).toThrow(/CORS_ORIGINS must be set in production/);
  });

  it("boots in production when CORS_ORIGINS is configured", async () => {
    const app = fakeApp({
      globalPrefix: "api/v1",
      corsOrigins: ["https://app.examora.test"],
      nodeEnv: "production",
    });
    expect(() => configureApp(app)).not.toThrow();
    const { origin, credentials } = (app.enableCors as jest.Mock).mock.calls[0][0];
    expect(credentials).toBe(true);
    const allowed = (o: string) =>
      new Promise((resolve) => origin(o, (_e: unknown, ok: boolean) => resolve(ok)));
    // The configured origins and any client's own web address; nothing else.
    await expect(allowed("https://app.examora.test")).resolves.toBe(true);
    await expect(allowed("https://learn.vds.in")).resolves.toBe(true);
    await expect(allowed("https://evil.example")).resolves.toBe(false);
  });

  it("falls back to reflect-any-origin outside production for developer convenience", () => {
    const app = fakeApp({ globalPrefix: "api/v1", corsOrigins: [], nodeEnv: "development" });
    expect(() => configureApp(app)).not.toThrow();
    expect(app.enableCors).toHaveBeenCalledWith({ origin: true, credentials: true });
  });
});
