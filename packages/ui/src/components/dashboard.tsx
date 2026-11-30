import * as React from "react";
import { cn } from "../lib/cn";

/**
 * Home-page dashboard kit (1.1, ADR-0036): the brand band, "Needs your
 * attention" cards, and small graphics (rings, trend lines, bars, date
 * tiles). Colour carries meaning and is the same for every client:
 *   URGENT   red    — overdue or not done
 *   WAITING  amber  — waiting on you
 *   UPCOMING blue   — coming up
 *   DONE     green  — all good
 * The client's brand colour (primary-*) is for the band, rings and links,
 * never for status. Status always comes with an icon and a word too.
 */

export type DashTone = "URGENT" | "WAITING" | "UPCOMING" | "DONE";

// --------------------------------------------------------------- links

type LinkLike = React.ComponentType<{
  href: string;
  className?: string;
  children?: React.ReactNode;
  "aria-label"?: string;
}>;

// Created on first use, not at import: this package is also imported by
// server components, where createContext must never run.
let linkContext: React.Context<LinkLike | null> | null = null;
const getLinkContext = () => (linkContext ??= React.createContext<LinkLike | null>(null));

/** Lets the kit use the app's own router link (next/link). Client components only. */
export function DashboardLinkProvider({
  link,
  children,
}: {
  link: LinkLike;
  children: React.ReactNode;
}) {
  const Ctx = getLinkContext();
  return <Ctx.Provider value={link}>{children}</Ctx.Provider>;
}

function DashLink(props: { href: string; className?: string; children?: React.ReactNode }) {
  const L = React.useContext(getLinkContext());
  if (L) return <L {...props} />;
  return (
    <a href={props.href} className={props.className}>
      {props.children}
    </a>
  );
}

// --------------------------------------------------------------- tones

const TONE = {
  URGENT: {
    card: "border-red-200 bg-red-50 dark:border-red-500/30 dark:bg-red-500/10",
    tile: "bg-red-600 text-white",
    num: "text-red-700 dark:text-red-300",
    tag: "bg-white text-red-700 dark:bg-black/30 dark:text-red-300",
    dot: "bg-red-600",
    soft: "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300",
    word: "Urgent",
  },
  WAITING: {
    card: "border-amber-200 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10",
    tile: "bg-amber-500 text-white",
    num: "text-amber-700 dark:text-amber-300",
    tag: "bg-white text-amber-800 dark:bg-black/30 dark:text-amber-300",
    dot: "bg-amber-500",
    soft: "bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
    word: "Waiting on you",
  },
  UPCOMING: {
    card: "border-blue-200 bg-blue-50 dark:border-blue-500/30 dark:bg-blue-500/10",
    tile: "bg-blue-600 text-white",
    num: "text-blue-700 dark:text-blue-300",
    tag: "bg-white text-blue-700 dark:bg-black/30 dark:text-blue-300",
    dot: "bg-blue-600",
    soft: "bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300",
    word: "Coming up",
  },
  DONE: {
    card: "border-emerald-200 bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-500/10",
    tile: "bg-emerald-600 text-white",
    num: "text-emerald-700 dark:text-emerald-300",
    tag: "bg-white text-emerald-700 dark:bg-black/30 dark:text-emerald-300",
    dot: "bg-emerald-600",
    soft: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
    word: "All good",
  },
} as const;

/** A soft tone pill's classes, for status chips outside the kit. */
export const toneSoft = (tone: DashTone): string => TONE[tone].soft;

// --------------------------------------------------------------- band

export interface BandAction {
  label: string;
  href: string;
  icon?: React.ReactNode;
}

/**
 * The coloured welcome band at the top of a home page, in the client's brand
 * colour, with a few quick actions (the first is the main one).
 */
export function HomeBand({
  eyebrow,
  title,
  subtitle,
  actions = [],
  aside,
}: {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: BandAction[];
  aside?: React.ReactNode;
}) {
  return (
    <section className="relative overflow-hidden rounded-2xl bg-primary-600 px-5 py-6 text-white shadow-soft sm:px-7">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full border-[36px] border-white/10"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 right-48 hidden h-52 w-52 rounded-full bg-white/10 md:block"
      />
      <div className="relative flex flex-wrap items-end justify-between gap-5">
        <div className="flex min-w-0 flex-col gap-1.5">
          {eyebrow ? <p className="text-sm font-medium text-white/85">{eyebrow}</p> : null}
          <h1 className="font-heading text-2xl font-bold sm:text-3xl">{title}</h1>
          {subtitle ? <p className="max-w-xl text-sm text-white/85">{subtitle}</p> : null}
        </div>
        {aside}
        {actions.length ? (
          <div className="flex flex-wrap gap-2">
            {actions.map((a, i) => (
              <DashLink
                key={a.href + a.label}
                href={a.href}
                className={cn(
                  "inline-flex h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white",
                  i === 0
                    ? "bg-white text-primary-700 hover:bg-primary-50"
                    : "border border-white/30 bg-white/15 text-white hover:bg-white/25",
                )}
              >
                {a.icon}
                {a.label}
              </DashLink>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}

// --------------------------------------------------------------- attention

export interface AttentionCardData {
  key: string;
  tone: DashTone;
  /** The big number or amount, already formatted. */
  value: string;
  label: string;
  detail?: string | null;
  href: string;
  action: string;
  icon: React.ReactNode;
  /** Overrides the tone's word on the tag. */
  word?: string;
}

function ArrowIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="h-4 w-4 shrink-0 fill-none stroke-current stroke-2 [stroke-linecap:round] [stroke-linejoin:round]"
    >
      <path d="M5 12h14M12 5l7 7-7 7" />
    </svg>
  );
}

export function AttentionCard({ item }: { item: AttentionCardData }) {
  const t = TONE[item.tone];
  return (
    <DashLink
      href={item.href}
      className={cn(
        "group flex min-w-0 flex-col gap-2.5 rounded-2xl border p-4 transition motion-safe:hover:-translate-y-0.5 hover:shadow-soft-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500",
        t.card,
      )}
    >
      <span className="flex items-center justify-between gap-2">
        <span
          className={cn(
            "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl [&>svg]:h-5 [&>svg]:w-5",
            t.tile,
          )}
        >
          {item.icon}
        </span>
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold",
            t.tag,
          )}
        >
          {item.tone === "URGENT" ? (
            <span className="relative flex h-2 w-2">
              <span
                className={cn(
                  "absolute inline-flex h-full w-full rounded-full opacity-60 motion-safe:animate-ping",
                  t.dot,
                )}
              />
              <span className={cn("relative inline-flex h-2 w-2 rounded-full", t.dot)} />
            </span>
          ) : null}
          {item.word ?? t.word}
        </span>
      </span>
      <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span
          className={cn("font-heading text-2xl font-extrabold tabular-nums sm:text-3xl", t.num)}
        >
          {item.value}
        </span>
        <span className="text-sm font-semibold text-neutral-800 dark:text-white/90">
          {item.label}
        </span>
      </span>
      {item.detail ? (
        <span className="line-clamp-2 text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
          {item.detail}
        </span>
      ) : null}
      <span
        className={cn("mt-auto flex items-center justify-between pt-1 text-sm font-bold", t.num)}
      >
        {item.action}
        <span className="transition motion-safe:group-hover:translate-x-0.5">
          <ArrowIcon />
        </span>
      </span>
    </DashLink>
  );
}

/**
 * "Needs your attention": the most urgent few as cards, the rest as chips,
 * or one green line when nothing is waiting.
 */
export function AttentionStrip({
  items,
  loading = false,
  max = 4,
  title = "Needs your attention",
  allClear = "All clear — nothing is waiting for you.",
}: {
  items: AttentionCardData[];
  loading?: boolean;
  max?: number;
  title?: string;
  allClear?: string;
}) {
  const cards = items.slice(0, max);
  const rest = items.slice(max);
  return (
    <section aria-labelledby="attention-title" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2
          id="attention-title"
          className="font-heading text-lg font-bold text-neutral-800 dark:text-white/90"
        >
          {title}
        </h2>
        {!loading && items.length ? (
          <span className="text-sm text-neutral-500 dark:text-neutral-400">Most urgent first</span>
        ) : null}
      </div>
      {loading ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-36 animate-pulse rounded-2xl bg-neutral-100 dark:bg-white/5"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <p
          className={cn(
            "flex items-center gap-2 rounded-2xl border px-4 py-3 text-sm font-semibold",
            TONE.DONE.card,
            TONE.DONE.num,
          )}
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="h-5 w-5 fill-none stroke-current stroke-2 [stroke-linecap:round] [stroke-linejoin:round]"
          >
            <path d="M20 6L9 17l-5-5" />
          </svg>
          {allClear}
        </p>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
            {cards.map((i) => (
              <AttentionCard key={i.key} item={i} />
            ))}
          </div>
          {rest.length ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-neutral-500 dark:text-neutral-400">Also waiting:</span>
              {rest.map((i) => (
                <DashLink
                  key={i.key}
                  href={i.href}
                  className="inline-flex h-9 items-center gap-2 rounded-xl border border-neutral-200 bg-white px-3 text-sm text-neutral-700 hover:border-neutral-300 dark:border-neutral-800 dark:bg-white/[0.03] dark:text-neutral-200 [&>svg]:h-4 [&>svg]:w-4"
                >
                  <span className={cn("flex [&>svg]:h-4 [&>svg]:w-4", TONE[i.tone].num)}>
                    {i.icon}
                  </span>
                  <b className={cn("tabular-nums", TONE[i.tone].num)}>{i.value}</b>
                  {i.label}
                </DashLink>
              ))}
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}

// --------------------------------------------------------------- panels

/** A plain dashboard card with a title and an optional badge or link. */
export function DashPanel({
  title,
  badge,
  className,
  children,
}: {
  title: React.ReactNode;
  badge?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      className={cn(
        "flex min-w-0 flex-col gap-4 rounded-2xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-white/[0.03]",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-heading text-base font-bold text-neutral-800 dark:text-white/90">
          {title}
        </h3>
        {badge}
      </div>
      {children}
    </section>
  );
}

export function PanelBadge({ children, tone }: { children: React.ReactNode; tone?: DashTone }) {
  return (
    <span
      className={cn(
        "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold",
        tone
          ? TONE[tone].soft
          : "bg-neutral-100 text-neutral-600 dark:bg-white/5 dark:text-neutral-300",
      )}
    >
      {children}
    </span>
  );
}

export function PanelLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <DashLink
      href={href}
      className="shrink-0 text-sm font-semibold text-primary-600 hover:underline dark:text-primary-400"
    >
      {children}
    </DashLink>
  );
}

// --------------------------------------------------------------- graphics

const C = 2 * Math.PI * 42;

/** A progress ring with the percentage in the middle. */
export function Ring({
  percent,
  size = 92,
  label,
  tone,
}: {
  percent: number | null;
  size?: number;
  /** Read by screen readers, e.g. "Attendance 91%". */
  label: string;
  /** Status colour instead of the brand colour. */
  tone?: DashTone;
}) {
  const p = percent === null ? 0 : Math.max(0, Math.min(100, percent));
  const stroke =
    tone === "URGENT"
      ? "stroke-red-600"
      : tone === "WAITING"
        ? "stroke-amber-500"
        : tone === "DONE"
          ? "stroke-emerald-600"
          : "stroke-primary-600";
  return (
    <div
      className="relative shrink-0"
      style={{ width: size, height: size }}
      role="img"
      aria-label={label}
    >
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle
          cx="50"
          cy="50"
          r="42"
          className="fill-none stroke-primary-100 dark:stroke-primary-500/20"
          strokeWidth="11"
        />
        <circle
          cx="50"
          cy="50"
          r="42"
          className={cn("fill-none transition-[stroke-dasharray] duration-700", stroke)}
          strokeWidth="11"
          strokeLinecap="round"
          strokeDasharray={`${((p / 100) * C).toFixed(1)} ${C.toFixed(1)}`}
        />
      </svg>
      <span
        aria-hidden="true"
        className="absolute inset-0 flex items-center justify-center font-heading font-extrabold tabular-nums text-neutral-800 dark:text-white"
        style={{ fontSize: Math.round(size * 0.21) }}
      >
        {percent === null ? "—" : `${Math.round(percent)}%`}
      </span>
    </div>
  );
}

/** A small filled trend line. */
export function Sparkline({
  values,
  label,
  height = 72,
}: {
  values: number[];
  label: string;
  height?: number;
}) {
  if (values.length < 2) return null;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const pts = values.map(
    (v, i) =>
      `${((i / (values.length - 1)) * 240).toFixed(1)},${(66 - ((v - min) / span) * 58).toFixed(1)}`,
  );
  return (
    <svg
      viewBox="0 0 240 70"
      preserveAspectRatio="none"
      className="w-full"
      style={{ height }}
      role="img"
      aria-label={label}
    >
      <polygon
        points={`0,70 ${pts.join(" ")} 240,70`}
        className="fill-primary-100 dark:fill-primary-500/20"
      />
      <polyline
        points={pts.join(" ")}
        className="fill-none stroke-primary-600 dark:stroke-primary-400"
        strokeWidth="2.5"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/** Small vertical bars, e.g. attendance per batch; the highlighted one in full colour. */
export function MiniBars({
  bars,
  label,
  height = 64,
}: {
  /** `alert` draws the bar in red (e.g. a batch under 75%). */
  bars: { label: string; value: number; highlight?: boolean; alert?: boolean }[];
  label: string;
  height?: number;
}) {
  const max = Math.max(1, ...bars.map((b) => b.value));
  return (
    <div
      className="flex items-end gap-2"
      style={{ height: height + 18 }}
      role="img"
      aria-label={label}
    >
      {bars.map((b, i) => (
        <div
          key={`${b.label}-${i}`}
          title={`${b.label}: ${b.value}`}
          className="flex min-w-0 flex-1 flex-col items-center gap-1"
        >
          <span
            className={cn(
              "w-full max-w-7 rounded-t-md rounded-b-sm",
              b.alert
                ? "bg-red-500"
                : b.highlight
                  ? "bg-primary-600"
                  : "bg-primary-300 dark:bg-primary-500/40",
            )}
            style={{ height: Math.max(4, Math.round((b.value / max) * height)) }}
          />
          <span
            className={cn(
              "w-full truncate text-center text-[11px]",
              b.highlight
                ? "font-bold text-neutral-800 dark:text-white"
                : "text-neutral-500 dark:text-neutral-400",
            )}
          >
            {b.label}
          </span>
        </div>
      ))}
    </div>
  );
}

/** One labelled bar, e.g. licence places used. Turns amber when nearly full. */
export function UsageBar({
  label,
  used,
  of,
  icon,
  note,
}: {
  label: string;
  used: number;
  of: number | null;
  icon?: React.ReactNode;
  note?: string;
}) {
  const pct = of ? Math.min(100, Math.round((used / of) * 100)) : null;
  const full = pct !== null && pct >= 90;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="flex min-w-0 items-center gap-2 font-semibold text-neutral-700 dark:text-neutral-200 [&>svg]:h-4 [&>svg]:w-4 [&>svg]:shrink-0 [&>svg]:text-neutral-400">
          {icon}
          <span className="truncate">{label}</span>
        </span>
        <span className="shrink-0 tabular-nums text-neutral-500 dark:text-neutral-400">
          <b
            className={
              full ? "text-amber-700 dark:text-amber-300" : "text-neutral-800 dark:text-white"
            }
          >
            {used.toLocaleString("en-IN")}
          </b>
          {of !== null ? ` / ${of.toLocaleString("en-IN")}` : " · no limit"}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-neutral-100 dark:bg-white/10">
        <span
          className={cn(
            "block h-full rounded-full motion-safe:animate-grow-x origin-left",
            full ? "bg-amber-500" : "bg-primary-600",
          )}
          style={{ width: `${pct ?? 0}%` }}
        />
      </div>
      {full && note ? (
        <span className="text-xs font-semibold text-amber-700 dark:text-amber-300">{note}</span>
      ) : null}
    </div>
  );
}

/** A split bar with a legend, e.g. fees paid / due / overdue. Parts get a 2px gap. */
export function SplitBar({
  parts,
  label,
}: {
  parts: { label: string; value: number; className: string }[];
  label: string;
}) {
  const shown = parts.filter((p) => p.value > 0);
  return (
    <div className="flex flex-col gap-2">
      <div
        className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-neutral-100 dark:bg-white/10"
        role="img"
        aria-label={label}
      >
        {shown.map((p) => (
          <span key={p.label} className={p.className} style={{ flexGrow: p.value }} />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-600 dark:text-neutral-300">
        {parts.map((p) => (
          <span key={p.label} className="inline-flex items-center gap-1.5">
            <span className={cn("h-2 w-2 rounded-sm", p.className)} />
            {p.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/** A calendar tile: month over day. */
export function DateTile({ date, tone = "UPCOMING" }: { date: Date; tone?: DashTone }) {
  const mon = date.toLocaleDateString("en-IN", { month: "short", timeZone: "Asia/Kolkata" });
  const day = date.toLocaleDateString("en-IN", { day: "numeric", timeZone: "Asia/Kolkata" });
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex h-12 w-11 shrink-0 flex-col items-center justify-center rounded-xl",
        TONE[tone].soft,
      )}
    >
      <span className="text-[10px] font-extrabold uppercase tracking-wider">{mon}</span>
      <span className="font-heading text-lg font-extrabold leading-tight tabular-nums">{day}</span>
    </span>
  );
}

/** A timeline row: time, coloured dot and line, title, meta and a status pill. */
export function TimelineRow({
  time,
  title,
  meta,
  tone,
  status,
  action,
  last = false,
}: {
  time: string;
  title: React.ReactNode;
  meta?: React.ReactNode;
  tone: DashTone;
  status: React.ReactNode;
  action?: { label: string; href: string };
  last?: boolean;
}) {
  return (
    <li className="flex gap-3">
      <span className="w-12 shrink-0 pt-3 text-sm font-bold tabular-nums text-neutral-500 dark:text-neutral-400">
        {time}
      </span>
      <span className="flex w-3 shrink-0 flex-col items-center" aria-hidden="true">
        <span
          className={cn(
            "mt-3.5 h-3 w-3 rounded-full ring-4 ring-white dark:ring-neutral-950",
            TONE[tone].dot,
          )}
        />
        {last ? null : <span className="w-0.5 flex-1 bg-neutral-200 dark:bg-neutral-800" />}
      </span>
      <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2 pb-3 pt-2">
        <span className="flex min-w-0 flex-col">
          <span className="text-sm font-semibold text-neutral-800 dark:text-white/90">{title}</span>
          {meta ? (
            <span className="text-xs text-neutral-500 dark:text-neutral-400">{meta}</span>
          ) : null}
        </span>
        <span className="flex items-center gap-2">
          <span className={cn("rounded-full px-2.5 py-1 text-xs font-bold", TONE[tone].soft)}>
            {status}
          </span>
          {action ? (
            <DashLink
              href={action.href}
              className="inline-flex h-8 items-center rounded-lg bg-red-600 px-3 text-xs font-bold text-white hover:bg-red-700"
            >
              {action.label}
            </DashLink>
          ) : null}
        </span>
      </span>
    </li>
  );
}
