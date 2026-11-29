"use client";

import * as React from "react";
import Link from "next/link";
import { Building2, Plus } from "lucide-react";
import type { ClientSummaryView } from "@examora/types";
import { Button } from "@examora/ui";
import { RequirePermission } from "@/components/require-permission";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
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

  const active = clients.filter((c) => !c.licence.block).length;
  const attention = clients.filter((c) => licenceState(c).tone !== "success").length;

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Clients"
        subtitle="Everyone who licenses Examora, their plan and how much of it they use."
        actions={
          <>
            <Link href="/platform/plans">
              <Button variant="secondary">Plans</Button>
            </Link>
            <Link href="/platform/clients/new">
              <Button icon={<Plus size={16} aria-hidden="true" />}>New client</Button>
            </Link>
          </>
        }
      />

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

      <Card density="compact" className="min-w-0">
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
            <table className="w-full min-w-[860px] text-left text-sm">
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
  );
}

export default function PlatformClientsPage() {
  return (
    <RequirePermission permission="platform:manage">
      <ClientsContent />
    </RequirePermission>
  );
}
