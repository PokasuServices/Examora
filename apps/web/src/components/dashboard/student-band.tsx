"use client";

import * as React from "react";
import { BookOpen, Flame, NotebookPen, Target, Trophy, Zap } from "lucide-react";
import { useAuth } from "@examora/auth-client";
import type { DailyQuizDashboard } from "@examora/types";
import { HomeBand, type BandAction } from "@examora/ui";
import { greeting, todayLabel } from "@/components/home/attention";
import { useHasModule } from "@/lib/modules";
import { useStudentApi } from "@/lib/student-api";

/** The streak and XP, on the band. */
function StreakPanel() {
  const api = useStudentApi();
  const [d, setD] = React.useState<DailyQuizDashboard | null>(null);
  React.useEffect(() => {
    api
      .dailyDashboard()
      .then(setD)
      .catch(() => setD(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!d) return null;
  const { currentStreak, bestStreak, xpTotal } = d.stats;
  return (
    <div className="flex flex-wrap gap-3">
      <div className="flex items-center gap-3 rounded-2xl border border-white/20 bg-white/10 px-4 py-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-500 text-white">
          <Flame className="h-5 w-5" aria-hidden="true" />
        </span>
        <span className="flex flex-col">
          <span className="font-heading text-lg font-extrabold tabular-nums">
            {currentStreak > 0 ? `${currentStreak}-day streak` : "Start a streak"}
          </span>
          <span className="text-xs text-white/80">
            {currentStreak === 0
              ? "Play today's quiz to begin"
              : currentStreak >= bestStreak
                ? "Your best ever!"
                : `Your best is ${bestStreak}`}
          </span>
        </span>
      </div>
      <div className="flex items-center gap-3 rounded-2xl border border-white/20 bg-white/10 px-4 py-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-yellow-400 text-yellow-950">
          <Trophy className="h-5 w-5" aria-hidden="true" />
        </span>
        <span className="flex flex-col">
          <span className="font-heading text-lg font-extrabold tabular-nums">
            {xpTotal.toLocaleString("en-IN")}
          </span>
          <span className="text-xs text-white/80">quiz points</span>
        </span>
      </div>
    </div>
  );
}

/** The student's welcome band (1.1, ADR-0036). */
export function StudentBand() {
  const { user } = useAuth();
  const practice = useHasModule("practice");
  const assignments = useHasModule("assignments");
  const student = !!user?.roles.includes("STUDENT");
  const ico = "h-4 w-4";
  const actions: BandAction[] = [
    {
      label: "Today's quiz",
      href: "/daily-quiz",
      icon: <Zap className={ico} aria-hidden="true" />,
    },
    { label: "Learn", href: "/learn", icon: <BookOpen className={ico} aria-hidden="true" /> },
  ];
  if (practice)
    actions.push({
      label: "Practice",
      href: "/practice",
      icon: <Target className={ico} aria-hidden="true" />,
    });
  if (assignments)
    actions.push({
      label: "Assignments",
      href: "/assignments",
      icon: <NotebookPen className={ico} aria-hidden="true" />,
    });
  return (
    <HomeBand
      eyebrow={todayLabel()}
      title={`${greeting()}, ${user?.firstName ?? "there"}`}
      subtitle="Here's what to focus on today. Every bit of practice counts."
      aside={student ? <StreakPanel /> : null}
      actions={actions}
    />
  );
}
