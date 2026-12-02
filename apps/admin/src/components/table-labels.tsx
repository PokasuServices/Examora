"use client";

import * as React from "react";

/**
 * Copies each column's header into its cells (data-label) for every
 * `table.table-stack`, so on phones a row reads as a labelled card (see
 * globals.css). Watches the page, so tables that load later are labelled too.
 * Setting attributes doesn't count as a change, so it never loops.
 */
export function TableLabels(): null {
  React.useEffect(() => {
    let frame = 0;
    const label = () => {
      frame = 0;
      document.querySelectorAll<HTMLTableElement>("table.table-stack").forEach((table) => {
        const heads: string[] = [];
        const headRow = table.tHead?.rows[table.tHead.rows.length - 1];
        for (const th of Array.from(headRow?.cells ?? [])) {
          const text = (th.textContent ?? "").trim();
          for (let i = 0; i < (th.colSpan || 1); i++) heads.push(text);
        }
        const rows = [
          ...Array.from(table.tBodies).flatMap((b) => Array.from(b.rows)),
          ...Array.from(table.tFoot?.rows ?? []),
        ];
        for (const row of rows) {
          let col = 0;
          for (const cell of Array.from(row.cells)) {
            // The first cell is the row's title: no label.
            const want = col === 0 || (cell.colSpan || 1) > 1 ? "" : (heads[col] ?? "");
            if (cell.getAttribute("data-label") !== want) cell.setAttribute("data-label", want);
            col += cell.colSpan || 1;
          }
        }
      });
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(label);
    };
    schedule();
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
  return null;
}
