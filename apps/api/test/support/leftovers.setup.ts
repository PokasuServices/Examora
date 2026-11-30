import { countRows } from "./leftovers";

/** Jest globalSetup: remember how many rows each table had (see leftovers.ts). */
export default async function rememberRowCounts(): Promise<void> {
  globalThis.__rowCountsBefore = await countRows();
}
