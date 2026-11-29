"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Lock } from "lucide-react";
import { useAuth } from "@examora/auth-client";
import { LICENCE_MODULES, type LicenceModuleKey } from "@examora/types";
import { MENU_GROUPS, STUDENT_MENU_GROUPS } from "@/config/menu";

interface Claim {
  path: string;
  module?: LicenceModuleKey;
  /** A stand-in shown when a module is off (e.g. Quizzes without the practice library). */
  fallback: boolean;
}

/** Every menu path, with the licensed module it belongs to (if any). */
const CLAIMS: Claim[] = [...MENU_GROUPS, ...STUDENT_MENU_GROUPS].flatMap((group) =>
  group.items.flatMap((item) => [
    ...[item.path, ...(item.also ?? [])]
      .filter((p): p is string => !!p && !item.external)
      .map((path) => ({
        path,
        module: item.module,
        fallback: !!("withoutModule" in item && item.withoutModule),
      })),
    ...(item.subItems ?? [])
      .filter((sub) => !sub.external)
      .map((sub) => ({ path: sub.path, module: sub.module ?? item.module, fallback: false })),
  ]),
);

/** The licensed module a page belongs to: the longest matching menu path decides. */
export function moduleForPath(pathname: string): LicenceModuleKey | null {
  let best: Claim | null = null;
  for (const c of CLAIMS) {
    if (pathname !== c.path && !pathname.startsWith(`${c.path}/`)) continue;
    if (
      !best ||
      c.path.length > best.path.length ||
      (c.path.length === best.path.length && c.fallback && !best.fallback)
    ) {
      best = c;
    }
  }
  return best && !best.fallback ? (best.module ?? null) : null;
}

/**
 * Shows "not part of your plan" instead of a page whose module the client's
 * licence doesn't include (ADR-0025) — e.g. a bookmarked link. The API refuses
 * those requests anyway; this just explains it.
 */
export function PlanGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "/";
  const licensed = useAuth().user?.client?.modules;
  const key = licensed ? moduleForPath(pathname) : null;
  if (!key || licensed?.includes(key)) return <>{children}</>;
  const name = LICENCE_MODULES.find((m) => m.key === key)?.name ?? key;
  return (
    <main className="flex min-h-[60vh] items-center justify-center p-4">
      <div className="max-w-md text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-primary-50 text-primary-600 dark:bg-primary-500/15 dark:text-primary-300">
          <Lock size={22} aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-xl font-semibold text-neutral-800 dark:text-white/90">
          {name} isn&rsquo;t part of your plan
        </h1>
        <p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400">
          Your institute&rsquo;s Examora licence doesn&rsquo;t include it. Ask your
          institute&rsquo;s admin if you need it.
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700"
        >
          Go to my home page
        </Link>
      </div>
    </main>
  );
}
