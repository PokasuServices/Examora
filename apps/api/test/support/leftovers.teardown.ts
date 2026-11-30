import { countRows, grown } from "./leftovers";

/**
 * Jest globalTeardown: report tables that gained rows during the run, i.e.
 * fixtures a spec left behind. Fails the run in CI, where nothing else
 * writes to the database; warns locally, where a dev server might.
 */
export default async function checkLeftovers(): Promise<void> {
  const before = globalThis.__rowCountsBefore;
  if (!before) return;
  const after = await countRows();
  if (!after) return;
  const tables = grown(before, after);
  if (tables.length === 0) return;
  const message = [
    "Tests left rows behind. Delete what each spec creates in its afterAll",
    "(watch for onDelete: SetNull, which only unhooks a row from its parent):",
    ...tables.map((t) => `  ${t}`),
  ].join("\n");
  if (process.env.CI) throw new Error(message);
  console.warn(`\n${message}\n`);
}
