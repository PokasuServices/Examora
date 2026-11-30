"use client";

import { SegmentedControl, type SegmentedOption } from "@/components/ui/segmented-control";
import type { DashboardScope } from "./scope";

const SCOPE_OPTIONS: SegmentedOption<DashboardScope>[] = [
  { value: "today", label: "Today" },
  { value: "week", label: "This Week" },
  { value: "month", label: "This Month" },
];

/**
 * The heading over the progress widgets, with the time scope shared by
 * Learning Progress and Upcoming Activities (see design spec §2.3). The
 * greeting itself lives on the student band above (1.1).
 */
export function TopNavigation({
  scope,
  onScopeChange,
}: {
  scope: DashboardScope;
  onScopeChange: (scope: DashboardScope) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="font-heading text-lg font-bold text-neutral-800 dark:text-white/90">
        Your progress
      </h2>
      <SegmentedControl
        aria-label="Dashboard time scope"
        options={SCOPE_OPTIONS}
        value={scope}
        onChange={onScopeChange}
      />
    </div>
  );
}
