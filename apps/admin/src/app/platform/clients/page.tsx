"use client";

import * as React from "react";
import Link from "next/link";
import { Building2, Plus } from "lucide-react";
import type { ClientSummaryView } from "@examora/types";
import { HomeBand } from "@examora/ui";
import { RequirePermission } from "@/components/require-permission";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Attention,
  greeting,
  HomeLinks,
  todayLabel,
  useFirstName,
  type LocalAttention,
} from "@/components/home/attention";
import { RetryInline } from "@/components/ui/retry-inline";
import { Skeleton } from "@/components/ui/skeleton";
import { UsageMeter } from "@/components/platform/platform-ui";
import { formatDate, licenceState, usePlatformApi } from "@/lib/platform-api";

const TH =
  "whitespace-nowrap border-b border-neutral-200 dark:border-neutral-800 px-4 py-3 text-sm font-medium text-neutral-700 dark:text-neutral-300";

function Stat({ label, value, note }: { label: string; value: number; note?: string }) {
  return (
    <Card density="compact">
      <p className="text-xs font-medium uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
        {label}
      </p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-neutral-800 dark:text-white/90">
        {value.toLocaleString("en-IN")}
      </p>
      {note ? <p className="text-xs text-neutral-500 dark:text-neutral-400">{note}</p> : null}
    </Card>
  );
}

function ClientsContent() {
  const api = usePlatformApi();
  const [status, setStatus] = React.useState<"loading" | "ready" | "error">("loading");
  const [clients, setClients] = React.useState<ClientSummaryView[]>([]);

  const load = React.useCallback(() => {
    setStatus("loading");
    api
      .clients()
      .then((rows) => {
        setClients(rows);
        setStatus("ready");
      })
      .catch(() => setStatus("error"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => load(), [load]);

  const first = useFirstName();
  const active = clients.filter((c) => !c.licence.block).length;
  const link = (rows: ClientSummaryView[]) =>
    rows.length === 1 ? `/platform/clients/${rows[0]!.id}` : "/platform/clients#clients";
  const names = (rows: ClientSummaryView[]) => rows.map((c) => c.name).join(", ");
  const soon = clients.filter((c) => {
    if (c.licence.block || !c.licence.endsAt) return false;
    return new Date(c.licence.endsAt).getTime() - Date.now() <= 30 * 86_400_000;
  });
  const blocked = clients.filter((c) => c.licence.block);
  const full = clients.filter((c) => {
    const l = c.licence.limits;
    const seats = (per: number | null, used: number) =>
      per !== null && used >= per * Math.max(1, c.institutes) * 0.9;
    return (
      !c.licence.block &&
      (seats(l.studentsPerInstitute, c.students) || seats(l.staffPerInstitute, c.staff))
    );
  });
  const ownerItems: LocalAttention[] =
    status === "ready"
      ? [
          {
            key: "clients.blocked",
            tone: "URGENT",
            count: blocked.length,
            label: blocked.length === 1 ? "client can't sign in" : "clients can't sign in",
            detail: `Suspended, expired or not started: ${names(blocked)}`,
            href: link(blocked),
            action: "Review licence",
          },
          {
            key: "clients.ending",
            tone: "WAITING",
            count: soon.length,
            label:
              soon.length === 1 ? "licence ends within 30 days" : "licences end within 30 days",
            detail: names(soon),
            href: link(soon),
            action: "Renew",
          },
          {
            key: "clients.full",
            tone: "WAITING",
            count: full.length,
            label: full.length === 1 ? "client nearly full" : "clients nearly full",
            detail: `90% of their student or staff places are used: ${names(full)}`,
            href: link(full),
            action: "Raise limits",
          },
        ]
      : [];
  const attention = clients.filter((c) => licenceState(c).tone !== "success").length;

  return (
    <HomeLinks>
      <main className="flex flex-col gap-6">
        <HomeBand
          eyebrow={todayLabel()}
          title={`${greeting()}, ${first}`}
          subtitle="Everyone who licenses Examora, their plan and how much of it they use."
          actions={[
            {
              label: "New client",
              href: "/platform/clients/new",
              icon: <Plus className="h-4 w-4" aria-hidden="true" />,
            },
            { label: "Plans", href: "/platform/plans" },
          ]}
        />
        <Attention extra={ownerItems} ready={status !== "loading"} />

        {status === "ready" && clients.length > 0 ? (
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat
              label="Clients"
              value={clients.length}
              note={attention ? `${attention} need attention` : `${active} active`}
            />
            <Stat label="Franchisees" value={clients.reduce((n, c) => n + c.institutes, 0)} />
            <Stat label="Staff" value={clients.reduce((n, c) => n + c.staff, 0)} />
            <Stat label="Students" value={clients.reduce((n, c) => n + c.students, 0)} />
          </div>
        ) : null}

        <Card density="compact" className="min-w-0" id="clients">
          {status === "loading" ? (
            <div className="flex flex-col gap-2 p-4">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : status === "error" ? (
            <RetryInline message="Couldn't load clients" onRetry={load} />
          ) : clients.length === 0 ? (
            <EmptyState
              icon={Building2}
              heading="No clients yet"
              body="Add the first institute that licenses Examora."
            />
          ) : (
            <div className="overflow-x-auto contain-layout">
              <table className="table-stack w-full min-w-[860px] text-left text-sm">
                <thead className="bg-neutral-50 dark:bg-white/[0.03]">
                  <tr>
                    <th className={TH}>Client</th>
                    <th className={TH}>Plan</th>
                    <th className={TH}>Licence</th>
                    <th className={TH}>Franchisees</th>
                    <th className={TH}>Staff</th>
                    <th className={TH}>Students</th>
                    <th className={TH}>Contact</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {clients.map((c) => {
                    const state = licenceState(c);
                    const per = c.licence.limits;
                    return (
                      <tr key={c.id} className="hover:bg-neutral-50 dark:hover:bg-white/[0.03]">
                        <td className="px-4 py-3">
                          <Link
                            href={`/platform/clients/${c.id}`}
                            className="font-medium text-primary-600 hover:underline dark:text-primary-400"
                          >
                            {c.name}
                          </Link>
                          <p className="text-xs text-neutral-500 dark:text-neutral-400">{c.slug}</p>
                        </td>
                        <td className="px-4 py-3 text-neutral-700 dark:text-neutral-300">
                          {c.licence.planName ?? "—"}
                        </td>
                        <td className="px-4 py-3">
                          <Chip tone={state.tone}>{state.label}</Chip>
                          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                            {c.licence.endsAt
                              ? `Until ${formatDate(c.licence.endsAt)}`
                              : "No end date"}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <UsageMeter
                            used={c.institutes}
                            limit={per.institutes}
                            label="Franchisees"
                          />
                        </td>
                        <td className="px-4 py-3 tabular-nums text-neutral-700 dark:text-neutral-300">
                          {c.staff.toLocaleString("en-IN")}
                        </td>
                        <td className="px-4 py-3 tabular-nums text-neutral-700 dark:text-neutral-300">
                          {c.students.toLocaleString("en-IN")}
                        </td>
                        <td className="px-4 py-3 text-neutral-600 dark:text-neutral-400">
                          {c.contactName ?? "—"}
                          {c.contactEmail ? (
                            <p className="text-xs text-neutral-500 dark:text-neutral-400">
                              {c.contactEmail}
                            </p>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        {status === "ready" && clients.length > 0 ? (
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Staff and student limits apply to each franchisee separately; open a client to see each
            one.
          </p>
        ) : null}
      </main>
    </HomeLinks>
  );
}

export default function PlatformClientsPage() {
  return (
    <RequirePermission permission="platform:manage">
      <ClientsContent />
    </RequirePermission>
  );
}
