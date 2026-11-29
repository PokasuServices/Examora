"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import type { PtmOptions } from "@examora/types";
import { PtmEventForm, ptmError } from "@/components/ptm-event-form";
import { RequirePermission } from "@/components/require-permission";
import { PageHeader } from "@/components/ui/page-header";
import { RetryInline } from "@/components/ui/retry-inline";
import { Skeleton } from "@/components/ui/skeleton";
import { usePtmApi } from "@/lib/ptm-api";

function NewPtmContent() {
  const api = usePtmApi();
  const router = useRouter();
  const [options, setOptions] = React.useState<PtmOptions | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const load = React.useCallback(() => {
    setFailed(false);
    api
      .options()
      .then(setOptions)
      .catch(() => setFailed(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  React.useEffect(() => load(), [load]);

  if (failed) return <RetryInline message="Couldn't load batches and staff" onRetry={load} />;
  if (!options) return <Skeleton className="h-96 w-full" />;
  return (
    <PtmEventForm
      options={options}
      saving={saving}
      error={error}
      onCancel={() => router.back()}
      onSave={async (input) => {
        setSaving(true);
        setError(null);
        try {
          const e = await api.create(input);
          router.push(`/centre/ptm/${e.id}`);
        } catch (err) {
          setError(ptmError(err, "Couldn't save the meeting"));
          setSaving(false);
        }
      }}
    />
  );
}

export default function NewPtmPage() {
  return (
    <RequirePermission permission="ptm:manage">
      <main className="flex flex-col gap-6">
        <PageHeader
          title="New parent meeting"
          subtitle="It is saved as a draft. Publish it when you're ready and the families are invited to book."
        />
        <NewPtmContent />
      </main>
    </RequirePermission>
  );
}
