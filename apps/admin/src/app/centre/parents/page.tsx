"use client";

import * as React from "react";
import { Search, UserPlus, Users, X } from "lucide-react";
import { ApiError, useAuth } from "@examora/auth-client";
import {
  GUARDIAN_RELATIONS,
  type GuardianRelation,
  type ParentAddResult,
  type ParentLinkRow,
} from "@examora/types";
import { Button, FieldError, Input, Label } from "@examora/ui";
import { RequirePermission } from "@/components/require-permission";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { RetryInline } from "@/components/ui/retry-inline";
import { SelectField } from "@/components/ui/select-field";
import { Skeleton } from "@/components/ui/skeleton";

const relationLabel = (r: GuardianRelation) =>
  GUARDIAN_RELATIONS.find((x) => x.key === r)?.label ?? r;

/** A readable starting password the coordinator can read out or send. */
function suggestPassword() {
  const words = ["sketch", "colour", "studio", "pencil", "canvas", "design", "poster", "palette"];
  const pick = () => words[Math.floor(Math.random() * words.length)]!;
  return `${pick()}-${pick()}-${Math.floor(1000 + Math.random() * 9000)}`;
}

function AddParent({
  row,
  onDone,
  onClose,
}: {
  row: ParentLinkRow;
  onDone: (msg: string) => void;
  onClose: () => void;
}) {
  const { request } = useAuth();
  const [first = "", ...rest] = (row.student.guardianName ?? "").split(" ");
  const [firstName, setFirst] = React.useState(first);
  const [lastName, setLast] = React.useState(
    rest.join(" ") || row.student.name.split(" ").slice(1).join(" "),
  );
  const [email, setEmail] = React.useState(row.student.guardianEmail ?? "");
  const [phone, setPhone] = React.useState(row.student.guardianPhone ?? "");
  const [relation, setRelation] = React.useState<GuardianRelation>("MOTHER");
  const [password, setPassword] = React.useState(suggestPassword());
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const r = await request<ParentAddResult>("/centre/parents", {
        method: "POST",
        body: {
          studentId: row.student.id,
          email,
          firstName,
          lastName: lastName || null,
          phone: phone || null,
          relation,
          password,
        },
      });
      onDone(
        r.created
          ? `Login made for ${firstName}: ${email} with password ${password}. Share it with them; they sign in as Parent.`
          : `${email} already had a parent login; it is now linked to ${row.student.name} too.`,
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't add the parent");
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={save}
      className="mt-3 flex flex-col gap-3 rounded-md bg-neutral-50 p-4 dark:bg-white/5"
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <Label htmlFor={`pf-${row.student.id}`}>First name</Label>
          <Input
            id={`pf-${row.student.id}`}
            value={firstName}
            onChange={(e) => setFirst(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor={`pl-${row.student.id}`}>Last name</Label>
          <Input
            id={`pl-${row.student.id}`}
            value={lastName}
            onChange={(e) => setLast(e.target.value)}
          />
        </div>
        <SelectField
          id={`pr-${row.student.id}`}
          label="Relation"
          value={relation}
          onChange={(v) => setRelation(v as GuardianRelation)}
          options={GUARDIAN_RELATIONS.map((r) => ({ value: r.key, label: r.label }))}
        />
        <div>
          <Label htmlFor={`pe-${row.student.id}`}>Email (their login)</Label>
          <Input
            id={`pe-${row.student.id}`}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor={`pp-${row.student.id}`}>Phone</Label>
          <Input
            id={`pp-${row.student.id}`}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor={`pw-${row.student.id}`}>Starting password</Label>
          <Input
            id={`pw-${row.student.id}`}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <p className="mt-1 text-xs text-neutral-500">
            Not used if this email already has a parent login.
          </p>
        </div>
      </div>
      {error ? <FieldError>{error}</FieldError> : null}
      <div className="flex justify-end gap-2">
        <Button type="button" size="sm" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="submit"
          size="sm"
          loading={saving}
          disabled={!firstName.trim() || !email.trim()}
        >
          Add parent
        </Button>
      </div>
    </form>
  );
}

function ParentsContent() {
  const { request } = useAuth();
  const [q, setQ] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [rows, setRows] = React.useState<ParentLinkRow[] | null>(null);
  const [status, setStatus] = React.useState<"loading" | "ready" | "error">("loading");
  const [open, setOpen] = React.useState<string | null>(null);
  const [note, setNote] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [filter, setFilter] = React.useState<"all" | "missing">("all");

  const load = React.useCallback(() => {
    request<ParentLinkRow[]>(`/centre/parents${search ? `?q=${encodeURIComponent(search)}` : ""}`, {
      method: "GET",
    })
      .then((r) => {
        setRows(r);
        setStatus("ready");
      })
      .catch(() => setStatus("error"));
  }, [request, search]);
  React.useEffect(() => load(), [load]);
  React.useEffect(() => {
    const t = setTimeout(() => setSearch(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  async function unlink(linkId: string, who: string, child: string) {
    setError(null);
    try {
      await request(`/centre/parents/${linkId}/remove`, { method: "POST" });
      setNote(`${who} is no longer linked to ${child}.`);
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't remove the link");
    }
  }

  const shown = (rows ?? []).filter((r) => filter === "all" || r.parents.length === 0);
  const missing = (rows ?? []).filter((r) => r.parents.length === 0).length;

  return (
    <main className="flex flex-col gap-6">
      <PageHeader
        title="Parents"
        subtitle="Give parents their own login. They see their child's attendance, tests, fees and meetings, book PTM slots and ask for leave."
      />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-1" role="tablist" aria-label="Show">
          {(
            [
              ["all", "All students"],
              ["missing", `No parent login${rows ? ` (${missing})` : ""}`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={filter === key}
              onClick={() => setFilter(key)}
              className={
                filter === key
                  ? "rounded-full bg-primary-600 px-3 py-1.5 text-sm font-medium text-white"
                  : "rounded-full px-3 py-1.5 text-sm font-medium text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-white/5"
              }
            >
              {label}
            </button>
          ))}
        </div>
        <div className="relative sm:w-72">
          <Search
            size={16}
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"
          />
          <Input
            aria-label="Search students or parents"
            placeholder="Search students or parents"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="pl-9"
          />
        </div>
      </div>
      {note ? (
        <p
          role="status"
          className="rounded-md bg-success-50 px-4 py-3 text-sm text-success-800 dark:bg-success-500/10 dark:text-success-300"
        >
          {note}
        </p>
      ) : null}
      {error ? <FieldError>{error}</FieldError> : null}
      <Card>
        {status === "loading" ? (
          <Skeleton className="h-40 w-full" />
        ) : status === "error" ? (
          <RetryInline message="Couldn't load students" onRetry={load} />
        ) : shown.length === 0 ? (
          <EmptyState
            icon={Users}
            tone="success"
            heading={
              filter === "missing" ? "Every student has a parent login" : "No students found"
            }
          />
        ) : (
          <ul className="divide-y divide-neutral-100 dark:divide-neutral-800">
            {shown.map((r) => (
              <li key={r.student.id} className="py-4">
                <div className="flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
                  <div className="min-w-0">
                    <p className="font-medium text-neutral-800 dark:text-white/90">
                      {r.student.name}
                    </p>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      {r.student.batches.join(", ") || "No batch"}
                      {r.student.instituteName ? ` · ${r.student.instituteName}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-col gap-2 md:items-end">
                    {r.parents.length === 0 ? (
                      <Chip tone="warning">No parent login</Chip>
                    ) : (
                      r.parents.map((p) => (
                        <div key={p.linkId} className="flex flex-wrap items-center gap-2 text-sm">
                          <span className="text-neutral-800 dark:text-white/90">
                            {p.name}{" "}
                            <span className="text-xs text-neutral-500">
                              · {relationLabel(p.relation)}
                            </span>
                          </span>
                          <span className="text-xs text-neutral-500">{p.email}</span>
                          {p.otherChildren.length ? (
                            <Chip>also {p.otherChildren.join(", ")}</Chip>
                          ) : null}
                          <Button
                            size="xss"
                            variant="ghost"
                            aria-label={`Unlink ${p.name}`}
                            onClick={() => void unlink(p.linkId, p.name, r.student.name)}
                          >
                            <X size={14} aria-hidden="true" />
                          </Button>
                        </div>
                      ))
                    )}
                    {open !== r.student.id ? (
                      <Button
                        size="xss"
                        variant="ghost"
                        onClick={() => {
                          setOpen(r.student.id);
                          setNote(null);
                        }}
                      >
                        <UserPlus size={14} aria-hidden="true" /> Add parent
                      </Button>
                    ) : null}
                  </div>
                </div>
                {open === r.student.id ? (
                  <AddParent
                    row={r}
                    onClose={() => setOpen(null)}
                    onDone={(msg) => {
                      setOpen(null);
                      setNote(msg);
                      load();
                    }}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </main>
  );
}

export default function ParentsPage() {
  return (
    <RequirePermission permission="parents:manage">
      <ParentsContent />
    </RequirePermission>
  );
}
