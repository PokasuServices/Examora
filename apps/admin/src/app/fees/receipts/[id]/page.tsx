"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@examora/ui";
import { FeeReceipt, RECEIPT_PRINT_CSS } from "@/components/fee-receipt";
import { useAsync } from "@/components/fees-ui";
import { RequirePermission } from "@/components/require-permission";
import { RetryInline } from "@/components/ui/retry-inline";
import { Skeleton } from "@/components/ui/skeleton";
import { useFeesApi } from "@/lib/fees-api";

function ReceiptContent() {
  const { id } = useParams<{ id: string }>();
  const api = useFeesApi();
  const { data, status, reload } = useAsync(() => api.receipt(id), [id]);
  if (status === "loading") return <Skeleton className="h-96 w-full" />;
  if (status === "error" || !data)
    return <RetryInline message="Couldn't load the receipt" onRetry={reload} />;
  return (
    <main className="flex flex-col gap-4">
      <style>{RECEIPT_PRINT_CSS}</style>
      <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-2">
        <Link
          href={`/fees/accounts/${data.payment.accountId}`}
          className="inline-flex items-center gap-1 text-sm font-medium text-primary-700 hover:underline dark:text-primary-300"
        >
          <ArrowLeft size={15} aria-hidden="true" /> {data.payment.student.name}&rsquo;s fees
        </Link>
        <Button size="sm" onClick={() => window.print()}>
          <Printer size={15} aria-hidden="true" /> Print
        </Button>
      </div>
      <FeeReceipt r={data} />
    </main>
  );
}

export default function ReceiptPage() {
  return (
    <RequirePermission permission="fees:collect">
      <ReceiptContent />
    </RequirePermission>
  );
}
