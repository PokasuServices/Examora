import { readFileSync } from "node:fs";

// The release version (e.g. 1.0.0) shown in the "Powered by Examora" mark.
// Every workspace package.json carries the same version; bump them together.
const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  env: { NEXT_PUBLIC_EXAMORA_VERSION: version },
  // "standalone" is required for apps/web/Dockerfile's runner stage, which
  // copies .next/standalone (see TD-010) — but its build-trace step symlinks
  // node_modules, which fails with EPERM on a Windows host without Developer
  // Mode/admin rights. Gated behind DOCKER_BUILD (set only by the Dockerfile)
  // rather than enabled unconditionally, so `pnpm build` keeps working for
  // every contributor regardless of their machine's symlink privileges — the
  // actual Docker/CI build environment is always Linux, where this is a no-op
  // distinction (Linux containers don't have this restriction either way).
  output: process.env.DOCKER_BUILD === "1" ? "standalone" : undefined,
  // Dev-only: keep compiled pages in memory for the whole session instead of
  // evicting them after 60s idle (default buffer: 5 pages), so navigating
  // back to a page never triggers a recompile. No effect on next build/start.
  onDemandEntries: {
    maxInactiveAge: 60 * 60 * 1000,
    pagesBufferLength: 200,
  },
  // One address for everyone (1.1, ADR-0038): /staff/* is the staff workspace
  // (apps/admin, basePath "/staff"), served from here so staff, students and
  // parents share one web address and one sign-in. ADMIN_INTERNAL_URL is where
  // this server reaches the admin app (fixed at build time).
  // A first visit to a staff page compiles it in dev, which can outlast the
  // default 30 s proxy timeout.
  experimental: { proxyTimeout: 180_000 },
  async rewrites() {
    const admin = (process.env.ADMIN_INTERNAL_URL ?? "http://localhost:3002").replace(/\/+$/, "");
    return [
      { source: "/staff", destination: `${admin}/staff` },
      { source: "/staff/:path*", destination: `${admin}/staff/:path*` },
    ];
  },
};

export default nextConfig;
