import { readFileSync } from "node:fs";

// The release version (e.g. 1.0.0) shown in the "Powered by Examora" mark.
// Every workspace package.json carries the same version; bump them together.
const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));

// One address for everyone (1.1, ADR-0038): the staff workspace lives under
// /staff and the student site (port 3000) passes /staff/* through to it, so
// staff, students and parents all use one web address. This app still listens
// on its own port (3002) behind it.
const basePath = process.env.NEXT_PUBLIC_ADMIN_BASE_PATH ?? "/staff";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  basePath,
  env: { NEXT_PUBLIC_EXAMORA_VERSION: version, NEXT_PUBLIC_ADMIN_BASE_PATH: basePath },
  // "standalone" is required for apps/admin/Dockerfile's runner stage, which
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
};

export default nextConfig;
