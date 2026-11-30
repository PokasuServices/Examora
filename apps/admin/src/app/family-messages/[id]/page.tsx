"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Send } from "lucide-react";
import { ApiError, useAuth } from "@examora/auth-client";
import type { FamilyThreadView } from "@examora/types";
import { Button, FieldError, Label } from "@examora/ui";
import { RequirePermission } from "@/components/require-permission";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { RetryInline } from "@/components/ui/retry-inline";
import { Skeleton } from "@/components/ui/skeleton";

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });

/** One family conversation (phase 11, ADR-0034). */
function ThreadContent() {
  const { id } = useParams<{ id: string }>();
  const { request } = useAuth();
  const [t, setT] = React.useState<FamilyThreadView | null>(null);
  const [status, setStatus] = React.useState<"loading" | "ready" | "error">("loading");
  const [reply, setReply] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(() => {
    setStatus("loading");
    request<FamilyThreadView>(`/family-messages/${id}`, { method: "GET" })
      .then((v) => {
        setT(v);
        setStatus("ready");
      })
      .catch(() => setStatus("error"));
  }, [request, id]);
  React.useEffect(() => load(), [load]);

  async function act(path: string, body?: object) {
    setBusy(true);
    setError(null);
    try {
      setT(
        await request<FamilyThreadView>(`/family-messages/${id}/${path}`, { method: "POST", body }),
      );
      if (path === "reply") setReply("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't do that");
    } finally {
      setBusy(false);
    }
  }

  if (status === "loading") return <Skeleton className="h-96 w-full" />;
  if (status === "error" || !t)
    return <RetryInline message="Couldn't load the conversation" onRetry={load} />;

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <Link
        href="/family-messages"
        className="inline-flex items-center gap-1 text-sm font-medium text-primary-700 hover:underline dark:text-primary-300"
      >
        <ArrowLeft size={15} aria-hidden="true" /> Family messages
      </Link>
      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-lg font-semibold text-neutral-800 dark:text-white/90">
              {t.subject}
            </h1>
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              {t.parent.name} about{" "}
              <Link href={`/students/${t.student.id}`} className="font-medium hover:underline">
                {t.student.name}
              </Link>{" "}
              · {t.instituteName}
            </p>
            <p className="text-xs text-neutral-500">
              Seen by {t.centreSide.map((p) => `${p.name} (${p.role.toLowerCase()})`).join(", ")}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {t.status === "CLOSED" ? (
              <Chip tone="neutral">Closed</Chip>
            ) : (
              <Chip tone="primary">Open</Chip>
            )}
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => void act(t.status === "CLOSED" ? "reopen" : "close")}
            >
              {t.status === "CLOSED" ? "Reopen" : "Close"}
            </Button>
          </div>
        </div>

        <ol className="flex flex-col gap-3" aria-label="Messages">
          {t.messages.map((m) => (
            <li
              key={m.id}
              className={m.author.isParent ? "flex justify-start" : "flex justify-end"}
            >
              <div
                className={
                  m.author.isParent
                    ? "max-w-[85%] rounded-lg rounded-bl-sm bg-neutral-100 px-3 py-2 text-sm text-neutral-800 dark:bg-white/10 dark:text-white/90"
                    : "max-w-[85%] rounded-lg rounded-br-sm bg-primary-600 px-3 py-2 text-sm text-white"
                }
              >
                <p className="mb-0.5 text-xs font-semibold">
                  {m.mine ? "You" : m.author.name}
                  {m.author.role ? (
                    <span className="font-normal opacity-80"> · {m.author.role}</span>
                  ) : null}
                  {m.author.isParent ? (
                    <span className="font-normal opacity-80"> · Parent</span>
                  ) : null}
                </p>
                <p className="whitespace-pre-wrap break-words">{m.body}</p>
                <p
                  className={
                    m.author.isParent
                      ? "mt-1 text-[11px] text-neutral-500"
                      : "mt-1 text-right text-[11px] text-white/80"
                  }
                >
                  {when(m.createdAt)}
                </p>
              </div>
            </li>
          ))}
        </ol>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void act("reply", { body: reply });
          }}
          className="flex flex-col gap-2 border-t border-neutral-100 pt-3 dark:border-neutral-800"
        >
          <Label htmlFor="family-reply">Reply to {t.parent.name}</Label>
          <textarea
            id="family-reply"
            rows={4}
            value={reply}
            maxLength={4000}
            onChange={(e) => setReply(e.target.value)}
            className="w-full rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm dark:border-neutral-800 dark:bg-neutral-900"
          />
          <p className="text-xs text-neutral-500">
            The parent is told by notification and email, and by text if your centre sends replies
            by text.
          </p>
          {error ? <FieldError>{error}</FieldError> : null}
          <div className="flex justify-end">
            <Button type="submit" size="sm" loading={busy} disabled={!reply.trim()}>
              <Send size={14} aria-hidden="true" /> Send reply
            </Button>
          </div>
        </form>
      </Card>
    </main>
  );
}

export default function FamilyThreadPage() {
  return (
    <RequirePermission permission="family:reply">
      <ThreadContent />
    </RequirePermission>
  );
}
