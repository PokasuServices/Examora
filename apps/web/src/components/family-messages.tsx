"use client";

import * as React from "react";
import { ArrowLeft, MessageSquarePlus, MessagesSquare, Send } from "lucide-react";
import { ApiError, useAuth } from "@examora/auth-client";
import type { FamilyInbox, FamilyThreadView } from "@examora/types";
import { Button, FieldError, Input, Label } from "@examora/ui";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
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

const textareaClass =
  "w-full rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30 dark:border-neutral-700 dark:bg-neutral-900";

function Thread({
  base,
  threadId,
  onBack,
  onChanged,
}: {
  base: string;
  threadId: string;
  onBack: () => void;
  onChanged: () => void;
}) {
  const { request } = useAuth();
  const [t, setT] = React.useState<FamilyThreadView | null>(null);
  const [status, setStatus] = React.useState<"loading" | "ready" | "error">("loading");
  const [reply, setReply] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(() => {
    setStatus("loading");
    request<FamilyThreadView>(`${base}/${threadId}`, { method: "GET" })
      .then((v) => {
        setT(v);
        setStatus("ready");
        onChanged();
      })
      .catch(() => setStatus("error"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request, base, threadId]);
  React.useEffect(() => load(), [load]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    setError(null);
    try {
      setT(
        await request<FamilyThreadView>(`${base}/${threadId}/reply`, {
          method: "POST",
          body: { body: reply },
        }),
      );
      setReply("");
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't send your message");
    } finally {
      setSending(false);
    }
  }

  if (status === "loading") return <Skeleton className="h-64 w-full" />;
  if (status === "error" || !t)
    return <RetryInline message="Couldn't load the conversation" onRetry={load} />;

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="mb-1 inline-flex items-center gap-1 text-sm font-medium text-primary-700 hover:underline dark:text-primary-300"
          >
            <ArrowLeft size={14} aria-hidden="true" /> All messages
          </button>
          <h2 className="text-base font-semibold text-neutral-800 dark:text-white/90">
            {t.subject}
          </h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            With{" "}
            {t.centreSide.map((p) => `${p.name} (${p.role.toLowerCase()})`).join(", ") ||
              "the centre"}
          </p>
        </div>
        {t.status === "CLOSED" ? <Chip tone="neutral">Closed</Chip> : null}
      </div>
      <ol className="flex flex-col gap-3" aria-label="Messages">
        {t.messages.map((m) => (
          <li key={m.id} className={m.mine ? "flex justify-end" : "flex justify-start"}>
            <div
              className={
                m.mine
                  ? "max-w-[85%] rounded-lg rounded-br-sm bg-primary-600 px-3 py-2 text-sm text-white"
                  : "max-w-[85%] rounded-lg rounded-bl-sm bg-neutral-100 px-3 py-2 text-sm text-neutral-800 dark:bg-white/10 dark:text-white/90"
              }
            >
              {!m.mine ? (
                <p className="mb-0.5 text-xs font-semibold">
                  {m.author.name}
                  {m.author.role ? (
                    <span className="font-normal opacity-80"> · {m.author.role}</span>
                  ) : null}
                </p>
              ) : null}
              <p className="whitespace-pre-wrap break-words">{m.body}</p>
              <p
                className={
                  m.mine
                    ? "mt-1 text-right text-[11px] text-white/80"
                    : "mt-1 text-[11px] text-neutral-500"
                }
              >
                {when(m.createdAt)}
              </p>
            </div>
          </li>
        ))}
      </ol>
      <form
        onSubmit={send}
        className="flex flex-col gap-2 border-t border-neutral-100 pt-3 dark:border-neutral-800"
      >
        <Label htmlFor={`reply-${t.id}`}>
          {t.status === "CLOSED" ? "Write again (this reopens the conversation)" : "Reply"}
        </Label>
        <textarea
          id={`reply-${t.id}`}
          rows={3}
          value={reply}
          maxLength={4000}
          onChange={(e) => setReply(e.target.value)}
          className={textareaClass}
        />
        {error ? <FieldError>{error}</FieldError> : null}
        <div className="flex justify-end">
          <Button type="submit" size="sm" loading={sending} disabled={!reply.trim()}>
            <Send size={14} aria-hidden="true" /> Send
          </Button>
        </div>
      </form>
    </Card>
  );
}

function NewMessage({
  base,
  firstName,
  onSent,
  onCancel,
}: {
  base: string;
  firstName: string;
  onSent: (id: string) => void;
  onCancel: () => void;
}) {
  const { request } = useAuth();
  const [subject, setSubject] = React.useState("");
  const [body, setBody] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    setError(null);
    try {
      const t = await request<FamilyThreadView>(base, { method: "POST", body: { subject, body } });
      onSent(t.id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't send your message");
      setSending(false);
    }
  }

  return (
    <Card>
      <form onSubmit={send} className="flex flex-col gap-3">
        <h2 className="text-base font-semibold text-neutral-800 dark:text-white/90">
          Write to {firstName}&rsquo;s mentors and centre
        </h2>
        <div>
          <Label htmlFor="msg-subject">Subject</Label>
          <Input
            id="msg-subject"
            value={subject}
            maxLength={120}
            placeholder="e.g. Help with sketching at home"
            onChange={(e) => setSubject(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="msg-body">Message</Label>
          <textarea
            id="msg-body"
            rows={5}
            value={body}
            maxLength={4000}
            onChange={(e) => setBody(e.target.value)}
            className={textareaClass}
          />
        </div>
        {error ? <FieldError>{error}</FieldError> : null}
        <div className="flex justify-end gap-2">
          <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            loading={sending}
            disabled={subject.trim().length < 3 || !body.trim()}
          >
            <Send size={14} aria-hidden="true" /> Send
          </Button>
        </div>
      </form>
    </Card>
  );
}

/** A parent's conversations with the centre about one child (phase 11, ADR-0034). */
export function FamilyMessages({
  childId,
  firstName,
  initialThread,
  onUnreadChange,
}: {
  childId: string;
  firstName: string;
  initialThread?: string | null;
  onUnreadChange?: () => void;
}) {
  const { request } = useAuth();
  const base = `/parent/children/${childId}/messages`;
  const [inbox, setInbox] = React.useState<FamilyInbox | null>(null);
  const [status, setStatus] = React.useState<"loading" | "ready" | "error">("loading");
  const [open, setOpen] = React.useState<string | null>(initialThread ?? null);
  const [writing, setWriting] = React.useState(false);

  const load = React.useCallback(() => {
    request<FamilyInbox>(base, { method: "GET" })
      .then((v) => {
        setInbox(v);
        setStatus("ready");
      })
      .catch(() => setStatus("error"));
  }, [request, base]);
  React.useEffect(() => load(), [load]);

  if (open)
    return (
      <Thread
        base={base}
        threadId={open}
        onBack={() => {
          setOpen(null);
          load();
        }}
        onChanged={() => onUnreadChange?.()}
      />
    );
  if (writing)
    return (
      <NewMessage
        base={base}
        firstName={firstName}
        onCancel={() => setWriting(false)}
        onSent={(id) => {
          setWriting(false);
          setOpen(id);
          load();
        }}
      />
    );
  if (status === "loading") return <Skeleton className="h-40 w-full" />;
  if (status === "error" || !inbox)
    return <RetryInline message="Couldn't load messages" onRetry={load} />;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          Write to {firstName}&rsquo;s mentors and the centre. You&rsquo;ll be told when they reply.
        </p>
        <Button size="sm" onClick={() => setWriting(true)}>
          <MessageSquarePlus size={15} aria-hidden="true" /> New message
        </Button>
      </div>
      <Card>
        {inbox.threads.length === 0 ? (
          <EmptyState
            icon={MessagesSquare}
            heading="No messages yet"
            body={`Ask about ${firstName}'s progress, a class, or anything the centre should know.`}
          />
        ) : (
          <ul className="divide-y divide-neutral-100 dark:divide-neutral-800">
            {inbox.threads.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => setOpen(t.id)}
                  className="flex w-full items-start justify-between gap-3 py-3 text-left hover:bg-neutral-50 dark:hover:bg-white/5"
                >
                  <span className="min-w-0">
                    <span className="flex items-center gap-2">
                      {t.unread ? (
                        <span
                          className="size-2 shrink-0 rounded-full bg-primary-600"
                          aria-label="New reply"
                        />
                      ) : null}
                      <span
                        className={
                          t.unread
                            ? "truncate font-semibold text-neutral-900 dark:text-white"
                            : "truncate font-medium text-neutral-800 dark:text-white/90"
                        }
                      >
                        {t.subject}
                      </span>
                    </span>
                    <span className="block truncate text-sm text-neutral-500 dark:text-neutral-400">
                      {t.lastAuthorName ? `${t.lastAuthorName}: ` : ""}
                      {t.preview}
                    </span>
                  </span>
                  <span className="shrink-0 text-right text-xs text-neutral-500">
                    {when(t.lastMessageAt)}
                    {t.status === "CLOSED" ? (
                      <span className="mt-1 block">
                        <Chip tone="neutral">Closed</Chip>
                      </span>
                    ) : null}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
