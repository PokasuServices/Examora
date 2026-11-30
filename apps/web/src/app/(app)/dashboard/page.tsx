"use client";

import * as React from "react";
import { RequireAuth } from "@/components/require-auth";
import { TopNavigation } from "@/components/dashboard/top-navigation";
import { StudentBand } from "@/components/dashboard/student-band";
import { ContinueLearning } from "@/components/dashboard/continue-learning";
import { KpiCards } from "@/components/dashboard/kpi-cards";
import { LearningProgress } from "@/components/dashboard/learning-progress";
import { RecommendedCourses } from "@/components/dashboard/recommended-courses";
import { UpcomingActivities } from "@/components/dashboard/upcoming-activities";
import { NotificationsWidget } from "@/components/dashboard/notifications-widget";
import { CommunityActivity } from "@/components/dashboard/community-activity";
import { QuickActions } from "@/components/dashboard/quick-actions";
import { DashboardFooter } from "@/components/dashboard/footer";
import type { DashboardScope } from "@/components/dashboard/scope";
import { HomeLinks, StudentAttention } from "@/components/home/attention";
import { useHasModule } from "@/lib/modules";

/**
 * The student's home (restyled in 1.1, ADR-0036): the band with streak and
 * quick actions, "Today's focus" across licensed modules, then progress.
 */
function DashboardContent() {
  const [scope, setScope] = React.useState<DashboardScope>("today");
  const community = useHasModule("community");

  return (
    <HomeLinks>
      <main className="flex flex-col gap-8">
        <StudentBand />

        <StudentAttention />

        <TopNavigation scope={scope} onScopeChange={setScope} />

        <div className="-mt-4 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_384px]">
          {/* Main column — things the student does */}
          <div className="flex flex-col gap-12 lg:order-1">
            <ContinueLearning />
            <KpiCards scope={scope} />
            <LearningProgress />
            <RecommendedCourses />
          </div>

          {/* Right rail — things the student is aware of */}
          <div className="flex flex-col gap-8 lg:order-2">
            <UpcomingActivities scope={scope} />
            <NotificationsWidget />
            {community ? <CommunityActivity /> : null}
            <QuickActions />
          </div>
        </div>

        <DashboardFooter />
      </main>
    </HomeLinks>
  );
}

export default function DashboardPage() {
  return (
    <RequireAuth>
      <DashboardContent />
    </RequireAuth>
  );
}
