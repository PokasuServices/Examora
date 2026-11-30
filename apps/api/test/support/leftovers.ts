import { PrismaClient } from "@examora/database";

/**
 * Tests share the demo client's database with the seed, so a spec that
 * forgets to clean up shows its fixtures to everyone using the demo, and
 * they pile up run after run. 100+ "Test 1" quizzes once pushed a new quiz
 * off the first page of the student catalog and failed an e2e test.
 * Count every table before a run and compare after it.
 */

// Append-only by design: nothing deletes audit entries.
const APPEND_ONLY = new Set(["_prisma_migrations", "audit_logs"]);

export type RowCounts = Record<string, number>;

export async function countRows(): Promise<RowCounts | null> {
  if (!process.env.DATABASE_URL) return null;
  const prisma = new PrismaClient();
  try {
    const rows = await prisma.$queryRawUnsafe<{ t: string; n: number }[]>(`
      select table_name as t,
        (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I', table_name), false, true, '')))[1]::text::int as n
      from information_schema.tables
      where table_schema = 'public' and table_type = 'BASE TABLE'`);
    return Object.fromEntries(rows.filter((r) => !APPEND_ONLY.has(r.t)).map((r) => [r.t, r.n]));
  } catch {
    return null; // No database to check (e.g. a pure unit run); say nothing.
  } finally {
    await prisma.$disconnect();
  }
}

export function grown(before: RowCounts, after: RowCounts): string[] {
  return Object.keys(after)
    .filter((t) => after[t]! > (before[t] ?? 0))
    .sort()
    .map((t) => `${t}: ${before[t] ?? 0} -> ${after[t]} (+${after[t]! - (before[t] ?? 0)})`);
}

declare global {
  var __rowCountsBefore: RowCounts | null | undefined;
}
