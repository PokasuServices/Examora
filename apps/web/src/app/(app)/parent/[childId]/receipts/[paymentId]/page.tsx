"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Printer } from "lucide-react";
import { useAuth } from "@examora/auth-client";
import type { FeeReceiptView } from "@examora/types";
import { Button } from "@examora/ui";
import { FeeReceipt, RECEIPT_PRINT_CSS } from "@/components/fee-receipt";
import { RequireAuth } from "@/components/require-auth";
import { RetryInline } from "@/components/ui/retry-inline";
import { Skeleton } from "@/components/ui/skeleton";

/** A child's fee receipt, for their parent (phase 7). */
function ReceiptContent() {
  const { childId, paymentId } = useParams<{ childId: string; paymentId: string }>();
  const { request } = useAuth();
  const [data, setData] = React.useState<FeeReceiptView | null>(null);
  const [status, setStatus] = React.useState<"loading" | "ready" | "error">("loading");
  const load = React.useCallback(() => {
    setStatus("loading");
    request<FeeReceiptView>(`/parent/children/${childId}/receipts/${paymentId}`, { method: "GET" })
      .then((d) => {
        setData(d);
        setStatus("ready");
      })
      .catch(() => setStatus("error"));
  }, [request, childId, paymentId]);
  React.useEffect(() => load(), [load]);

  if (status === "loading") return <Skeleton className="h-96 w-full" />;
  if (status === "error" || !data)
    return <RetryInline message="Couldn't load the receipt" onRetry={load} />;
  return (
    <main className="flex flex-col gap-4">
      <style>{RECEIPT_PRINT_CSS}</style>
      <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-2">
        <Link
          href={`/parent/${childId}`}
          className="inline-flex items-center gap-1 text-sm font-medium text-primary-700 hover:underline dark:text-primary-300"
        >
          <ArrowLeft size={15} aria-hidden="true" /> {data.student.name}
        </Link>
        <Button size="sm" onClick={() => window.print()}>
          <Printer size={15} aria-hidden="true" /> Print or save as PDF
        </Button>
      </div>
      <FeeReceipt r={data} />
    </main>
  );
}

export default function ParentReceiptPage() {
  return (
    <RequireAuth>
      <ReceiptContent />
    </RequireAuth>
  );
}
