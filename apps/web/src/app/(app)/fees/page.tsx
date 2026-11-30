"use client";

import * as React from "react";
import { Wallet } from "lucide-react";
import { useAuth } from "@examora/auth-client";
import type { MyFeesView } from "@examora/types";
import { FeeAccountCard } from "@/components/fee-account-card";
import { PayOnlineButton } from "@/components/pay-online";
import { RequireAuth } from "@/components/require-auth";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { RetryInline } from "@/components/ui/retry-inline";
import { Skeleton } from "@/components/ui/skeleton";

/** A student's own fees (phase 5, ADR-0028): what's paid, what's next, receipts. */
function FeesContent() {
  const { request } = useAuth();
  const [data, setData] = React.useState<MyFeesView | null>(null);
  const [status, setStatus] = React.useState<"loading" | "ready" | "error">("loading");
  const load = React.useCallback(() => {
    setStatus("loading");
    request<MyFeesView>("/me/fees", { method: "GET" })
      .then((d) => {
        setData(d);
        setStatus("ready");
      })
      .catch(() => setStatus("error"));
  }, [request]);
  React.useEffect(() => load(), [load]);

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Fees"
        subtitle={
          data?.online
            ? "Your fee, what you've paid and what's due next. Pay online or at your centre's office; your receipt appears here."
            : "Your fee, what you've paid and what's due next. Pay at your centre's office; your receipt appears here."
        }
      />
      {status === "loading" ? (
        <Skeleton className="h-48 w-full" />
      ) : status === "error" || !data ? (
        <RetryInline message="Couldn't load your fees" onRetry={load} />
      ) : data.accounts.length === 0 ? (
        <Card>
          <EmptyState
            icon={Wallet}
            heading="No fees yet"
            body="When your centre sets up your fee, the instalments and receipts appear here."
          />
        </Card>
      ) : (
        data.accounts.map((a) => (
          <FeeAccountCard
            key={a.id}
            a={a}
            receiptHref={(id) => `/fees/receipts/${id}`}
            action={
              data.online && a.status === "ACTIVE" && a.balance > 0 ? (
                <PayOnlineButton
                  a={a}
                  online={data.online}
                  apiBase="/me/fees"
                  receiptHref={(id) => `/fees/receipts/${id}`}
                  onPaid={load}
                />
              ) : null
            }
          />
        ))
      )}
    </main>
  );
}

export default function FeesPage() {
  return (
    <RequireAuth>
      <FeesContent />
    </RequireAuth>
  );
}
