"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, Check, Columns2, Copy, Loader2, Orbit, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { KgCode, KgEdge, KgGraph, KgEdgeDetail, KgHopHint, KgNode, KgNodeDetail, KgNodePage, KgOverview } from "@/lib/kg/types";
import { FALLBACK_COLOR, layerName, splitKeyProps, useKgGet } from "./api";
import type { RelSelection } from "./RelationshipView";

export type DrawerTarget =
  | { kind: "node"; id: string; seed?: KgNode }
  | { kind: "type"; label: string }
  | { kind: "edge"; edge: KgEdge; source?: KgNode; target?: KgNode };

export interface DrawerActions {
  onClose: () => void;
  onOpenNode: (n: KgNode) => void;
  onOpenType: (label: string) => void;
  onExplore: (n: KgNode, opts?: { rel?: string; dir?: "in" | "out" }) => void;
  onOpenRelationship: (sel: RelSelection) => void;
}

/** Right-hand panel (bottom sheet on phones) for one node, one node type, or one relationship. */
export function NodeDrawer({ target, overview, colors, ...actions }: { target: DrawerTarget; overview: KgOverview; colors: Map<string, string> } & DrawerActions) {
  return target.kind === "node" ? (
    <NodePanel key={target.id} id={target.id} seed={target.seed} overview={overview} colors={colors} {...actions} />
  ) : target.kind === "edge" ? (
    <EdgePanel key={target.edge.id} edge={target.edge} source={target.source} target={target.target} overview={overview} colors={colors} {...actions} />
  ) : (
    <TypePanel key={target.label} label={target.label} overview={overview} colors={colors} {...actions} />
  );
}

// ---------------------------------------------------------------- shared bits

function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { key: T; label: string }[]; value: T; onChange: (t: T) => void }) {
  return (
    <div role="tablist" className="flex gap-1 border-b px-3">
      {tabs.map((t) => (
        <button
          key={t.key}
          role="tab"
          aria-selected={value === t.key}
          onClick={() => onChange(t.key)}
          className={cn("-mb-px border-b-2 px-2 py-2 text-xs font-medium transition-colors", value === t.key ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

function Header({ color, kicker, title, onKicker, onClose, children }: { color: string; kicker: string; title: string; onKicker?: () => void; onClose: () => void; children?: React.ReactNode }) {
  return (
    <div className="space-y-1.5 border-b p-3">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <button disabled={!onKicker} onClick={onKicker} className="flex items-center gap-1.5 text-xs text-muted-foreground enabled:hover:text-foreground enabled:hover:underline">
            <span className="size-2 rounded-full" style={{ background: color }} />
            {kicker}
          </button>
          <h3 className="mt-0.5 line-clamp-2 font-semibold break-words" title={title}>{title}</h3>
        </div>
        <Button size="icon-sm" variant="ghost" aria-label="Close panel" onClick={onClose}><X /></Button>
      </div>
      {children}
    </div>
  );
}

const isNumArray = (v: unknown) => Array.isArray(v) && v.length > 16 && v.every((x) => typeof x === "number");
/** A string holding a JSON object or array (some graph properties store records that way) -> the parsed value. */
const looksJson = (x: unknown) => typeof x === "string" && /^\s*[[{]/.test(x);
function unJson(v: unknown): unknown {
  if (looksJson(v)) { try { return JSON.parse(v as string); } catch { return v; } }
  if (Array.isArray(v) && v.some(looksJson)) return v.map(unJson);
  return v;
}
function fmt(raw: unknown): string {
  const v = unJson(raw);
  if (v == null) return "";
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (isNumArray(v)) return `[${(v as unknown[]).length} numbers]`;
  if (Array.isArray(v) && v.every((x) => x == null || typeof x !== "object")) return v.join(", ");
  return JSON.stringify(v, null, 2);
}

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
/** Objects, or lists holding objects: shown as a table, and given the full width of the property list. */
const isStructured = (raw: unknown) => { const v = unJson(raw); return isRecord(v) || (Array.isArray(v) && v.some((x) => typeof x === "object" && x !== null)); };
const cellCls = "border-b border-border/60 px-1.5 py-1 align-top last:border-b-0";

/** A parsed JSON value as nested tables: an object is a key / value table, a list of small objects is a column table, other lists are numbered records. */
function JsonTable({ value }: { value: unknown }) {
  if (value == null || value === "") return <span className="text-muted-foreground">—</span>;
  if (typeof value !== "object") return <span className="break-words">{String(value)}</span>;
  if (Array.isArray(value)) {
    if (value.length === 0) return <span className="text-muted-foreground">none</span>;
    if (!value.some((x) => typeof x === "object" && x !== null)) return <span className="break-words">{value.map(String).join(", ")}</span>;
    const cols = value.every(isRecord) ? [...new Set(value.flatMap((x) => Object.keys(x as Record<string, unknown>)))] : [];
    if (cols.length > 0 && cols.length <= 3) {
      return (
        <table className="w-full table-fixed border-collapse overflow-hidden rounded ring-1 ring-border">
          <thead className="bg-muted/60">
            <tr>{cols.map((c) => <th key={c} className="px-1.5 py-1 text-left font-medium text-muted-foreground break-words">{c}</th>)}</tr>
          </thead>
          <tbody>
            {value.map((row, i) => (
              <tr key={i} className="border-t border-border/60">
                {cols.map((c) => <td key={c} className="px-1.5 py-1 align-top break-all"><JsonTable value={(row as Record<string, unknown>)[c]} /></td>)}
              </tr>
            ))}
          </tbody>
        </table>
      );
    }
    return (
      <div className="space-y-2">
        {value.map((item, i) => (
          <div key={i}>
            {value.length > 1 && <div className="mb-0.5 text-[10px] font-medium tracking-wide text-muted-foreground uppercase">{i + 1} of {value.length}</div>}
            <JsonTable value={item} />
          </div>
        ))}
      </div>
    );
  }
  return (
    <table className="w-full table-fixed border-collapse overflow-hidden rounded ring-1 ring-border">
      <tbody>
        {Object.entries(value).map(([k, v]) => (
          <tr key={k}>
            <th scope="row" className={cn(cellCls, "w-[38%] bg-muted/40 text-left font-medium text-muted-foreground break-words")}>{k}</th>
            <td className={cn(cellCls, "min-w-0 break-words")}><JsonTable value={v} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function PropValue({ value }: { value: unknown }) {
  const [open, setOpen] = useState(false);
  const [raw, setRaw] = useState(false);
  const s = fmt(value);
  const parsed = unJson(value);
  if (isStructured(value)) {
    const long = s.split("\n").length > 14;
    return (
      <div className="min-w-0 space-y-1">
        <div className="flex justify-end gap-0.5 text-[10px]">
          {(["Table", "JSON"] as const).map((m) => (
            <button key={m} onClick={() => setRaw(m === "JSON")} aria-pressed={raw === (m === "JSON")} className={cn("rounded px-1.5 py-0.5 font-medium", raw === (m === "JSON") ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground")}>{m}</button>
          ))}
        </div>
        <div className={cn("relative text-[11px] leading-snug", !open && long && "max-h-64 overflow-hidden")}>
          {raw ? <pre className="overflow-x-auto rounded bg-muted/60 p-1.5 font-mono whitespace-pre-wrap break-words">{s}</pre> : <JsonTable value={parsed} />}
          {!open && long && <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-card to-transparent" />}
        </div>
        {long && <button onClick={() => setOpen(!open)} className="text-[11px] font-medium text-primary hover:underline">{open ? "Show less" : "Show more"}</button>}
      </div>
    );
  }
  const code = s.includes("\n");
  const long = s.length > 140 || s.split("\n").length > 3;
  return (
    <div className="min-w-0">
      {code ? (
        <pre className={cn("overflow-x-auto rounded bg-muted/60 p-1.5 font-mono text-[11px] leading-snug whitespace-pre-wrap break-words", !open && long && "max-h-16 overflow-hidden")}>{s}</pre>
      ) : (
        <p className={cn("text-xs break-words", !open && long && "line-clamp-3")}>{s}</p>
      )}
      {long && <button onClick={() => setOpen(!open)} className="mt-0.5 text-[11px] font-medium text-primary hover:underline">{open ? "Show less" : "Show more"}</button>}
    </div>
  );
}

const SKIP_AUTO = new Set(["id", "name", "title", "summary", "kind", "label"]);

// ---------------------------------------------------------------- node

function NodePanel({ id, seed, overview, colors, onClose, onOpenNode, onOpenType, onExplore, onOpenRelationship }: { id: string; seed?: KgNode; overview: KgOverview; colors: Map<string, string> } & DrawerActions) {
  const [detail, setDetail] = useState<KgNodeDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"summary" | "rels" | "props" | "code">("summary");
  const kgGet = useKgGet();
  const [filter, setFilter] = useState("");
  const [copied, setCopied] = useState(false);
  const [openRows, setOpenRows] = useState<Set<string>>(new Set());

  useEffect(() => {
    const ctrl = new AbortController();
    kgGet<KgNodeDetail>("node", { id }, ctrl.signal).then(setDetail).catch((e) => { if (!ctrl.signal.aborted) setError(e.message); });
    return () => ctrl.abort();
  }, [id, kgGet]);

  const node: KgNode | undefined = detail?.node ?? seed;
  const label = node?.label ?? "";
  const info = overview.labels.find((l) => l.label === label);
  const props = useMemo(() => Object.entries(detail?.node.props ?? {}).filter(([, v]) => v != null && v !== ""), [detail]);

  const keyProps = useMemo(() => {
    if (!detail) return [];
    const p = detail.node.props;
    const wanted = splitKeyProps(info?.keyProps).filter((k) => !SKIP_AUTO.has(k) && p[k] != null && p[k] !== "");
    if (wanted.length) return wanted.map((k) => [k, p[k]] as const);
    // No key props declared: show the first few short, simple values.
    return props.filter(([k, v]) => !SKIP_AUTO.has(k) && !isNumArray(v) && fmt(v).length <= 80 && !fmt(v).includes("\n")).slice(0, 8);
  }, [detail, info, props]);

  const hints = detail?.hopHints ?? [];
  const out = hints.filter((h) => h.direction === "out"), inn = hints.filter((h) => h.direction === "in");
  const shownProps = props.filter(([k, v]) => !filter || k.toLowerCase().includes(filter.toLowerCase()) || fmt(v).toLowerCase().includes(filter.toLowerCase()));
  const summary = (detail?.node.props.summary as string | undefined) ?? node?.summary ?? null;

  const copy = async () => {
    try { await navigator.clipboard.writeText(id); setCopied(true); setTimeout(() => setCopied(false), 1200); } catch { /* clipboard blocked */ }
  };

  const hintRow = (h: KgHopHint) => {
    const key = `${h.direction}${h.type}`, open = openRows.has(key);
    return (
    <li key={key}>
     <div className="group flex items-center gap-1">
      <button
        onClick={() => { if (node) onExplore(node, { rel: h.type, dir: h.direction }); setOpenRows((r) => { const n = new Set(r); if (n.has(key)) n.delete(key); else n.add(key); return n; }); }}
        aria-expanded={open}
        title={`Show these ${h.count} in Explore and list them here`}
        className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-xs hover:bg-muted"
      >
        {h.direction === "out" ? <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" /> : <ArrowLeft className="size-3.5 shrink-0 text-muted-foreground" />}
        <span className="truncate font-medium">{h.type}</span>
        <span className="flex shrink-0 items-center gap-1 text-muted-foreground">
          {h.neighbourLabels.slice(0, 2).map((l) => <span key={l} className="flex items-center gap-1"><span className="size-1.5 rounded-full" style={{ background: colors.get(l) ?? FALLBACK_COLOR }} />{l}</span>)}
        </span>
        <span className="ml-auto pl-1 tabular-nums text-muted-foreground">{h.count.toLocaleString()}</span>
      </button>
      {h.neighbourLabels[0] && (
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label={`All ${label} ${h.type} ${h.neighbourLabels[0]} links side by side`}
          title="See all links of this kind side by side"
          onClick={() => onOpenRelationship({ type: h.type, a: label, b: h.neighbourLabels[0] })}
        >
          <Columns2 />
        </Button>
      )}
     </div>
     {open && <NeighbourList id={id} rel={h.type} dir={h.direction} total={h.count} colors={colors} onOpenNode={onOpenNode} />}
    </li>
    );
  };

  return (
    <div className="flex h-full flex-col">
      <Header color={colors.get(label) ?? FALLBACK_COLOR} kicker={label || "Node"} title={node?.name ?? id} onKicker={label ? () => onOpenType(label) : undefined} onClose={onClose}>
        <div className="flex items-center gap-1">
          <code className="min-w-0 flex-1 truncate text-[11px] text-muted-foreground" title={id}>{id}</code>
          <Button size="icon-xs" variant="ghost" aria-label="Copy id" onClick={copy}>{copied ? <Check /> : <Copy />}</Button>
        </div>
        <Button size="sm" className="w-full" disabled={!node} onClick={() => node && onExplore(node)}><Orbit /> Explore from here</Button>
      </Header>
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { key: "summary", label: "Summary" },
          { key: "rels", label: `Relationships${detail ? ` (${hints.length})` : ""}` },
          { key: "props", label: `Properties${detail ? ` (${props.length})` : ""}` },
          ...(info?.hasCode ? [{ key: "code" as const, label: "Code" }] : []),
        ]}
      />
      <div className="min-h-0 flex-1 overflow-y-auto p-3 text-sm">
        {error ? <p className="text-xs text-destructive">{error}</p> : !detail ? <Loader2 className="size-4 animate-spin text-muted-foreground" /> : tab === "summary" ? (
          <div className="space-y-4">
            {summary && <PropValue value={summary} />}
            {keyProps.length > 0 && (
              <dl className="grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-3 gap-y-1.5">
                {keyProps.map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="truncate text-xs text-muted-foreground" title={k}>{k}</dt>
                    <dd className="min-w-0"><PropValue value={v} /></dd>
                  </div>
                ))}
              </dl>
            )}
            {hints.length > 0 && (
              <div>
                <div className="mb-1 text-xs font-medium text-muted-foreground">Top connections</div>
                <ul className="space-y-0.5">{[...hints].sort((a, b) => b.count - a.count).slice(0, 4).map(hintRow)}</ul>
                {hints.length > 4 && <button onClick={() => setTab("rels")} className="mt-1 text-[11px] font-medium text-primary hover:underline">All {hints.length} relationships</button>}
              </div>
            )}
          </div>
        ) : tab === "rels" ? (
          <div className="space-y-3">
            {hints.length === 0 && <p className="text-xs text-muted-foreground">No relationships.</p>}
            {out.length > 0 && <div><div className="mb-1 text-xs font-medium text-muted-foreground">Outgoing</div><ul className="space-y-0.5">{out.map(hintRow)}</ul></div>}
            {inn.length > 0 && <div><div className="mb-1 text-xs font-medium text-muted-foreground">Incoming</div><ul className="space-y-0.5">{inn.map(hintRow)}</ul></div>}
            <p className="text-[11px] text-muted-foreground">Click a row to add those neighbours to Explore and list their names. <Columns2 className="inline size-3" /> shows every link of that kind side by side.</p>
          </div>
        ) : tab === "code" ? (
          <CodePanel id={id} />
        ) : (
          <div className="space-y-2">
            <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter properties…" className="h-7" aria-label="Filter properties" />
            <dl className="divide-y">
              {shownProps.map(([k, v]) => (
                <div key={k} className={cn("grid gap-2 py-1.5", isStructured(v) ? "grid-cols-1 gap-1" : "grid-cols-[7rem_minmax(0,1fr)]")}>
                  <dt className="truncate text-xs text-muted-foreground" title={k}>{k}</dt>
                  <dd className="min-w-0"><PropValue value={v} /></dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </div>
    </div>
  );
}

/** Names of the nodes at the other end of one relationship type, listed under its row; click a name to open it. */
function NeighbourList({ id, rel, dir, total, colors, onOpenNode }: { id: string; rel: string; dir: "in" | "out"; total: number; colors: Map<string, string>; onOpenNode: (n: KgNode) => void }) {
  const kgGet = useKgGet();
  const [items, setItems] = useState<KgNode[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    kgGet<KgGraph>("expand", { id, rel, dir, limit: 100 }, ctrl.signal)
      .then((g) => setItems(g.nodes.filter((n) => n.id !== id).sort((a, b) => a.name.localeCompare(b.name))))
      .catch((e) => { if (!ctrl.signal.aborted) setError(e.message); });
    return () => ctrl.abort();
  }, [id, rel, dir, kgGet]);
  return (
    <div className="mt-0.5 mb-1.5 ml-5 border-l pl-2">
      {error ? <p className="text-[11px] text-destructive">{error}</p> : !items ? <Loader2 className="size-3.5 animate-spin text-muted-foreground" /> : (
        <ul className="space-y-0.5">
          {items.map((n) => (
            <li key={n.id}>
              <button onClick={() => onOpenNode(n)} title={n.id} className="flex w-full min-w-0 items-center gap-1.5 rounded px-1.5 py-1 text-left text-xs hover:bg-muted">
                <span className="size-1.5 shrink-0 rounded-full" style={{ background: colors.get(n.label) ?? FALLBACK_COLOR }} />
                <span className="truncate">{n.name}</span>
              </button>
            </li>
          ))}
          {items.length < total && <li className="px-1.5 text-[11px] text-muted-foreground">Showing {items.length} of {total.toLocaleString()}</li>}
        </ul>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- relationship

/** One relationship: its type, both ends (click to open), and every property it holds. */
function EdgePanel({ edge, source, target, overview, colors, onClose, onOpenNode, onOpenRelationship }: { edge: KgEdge; source?: KgNode; target?: KgNode; overview: KgOverview; colors: Map<string, string> } & DrawerActions) {
  const [detail, setDetail] = useState<KgEdgeDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const kgGet = useKgGet();

  useEffect(() => {
    const ctrl = new AbortController();
    kgGet<KgEdgeDetail>("edge", { source: edge.source, type: edge.type, target: edge.target }, ctrl.signal)
      .then(setDetail)
      .catch((e) => { if (!ctrl.signal.aborted) setError(e.message); });
    return () => ctrl.abort();
  }, [edge.source, edge.type, edge.target, kgGet]);

  const from = detail?.source ?? source, to = detail?.target ?? target;
  const rel = overview.relationships.find((r) => r.type === edge.type && (!from || r.from.includes(from.label)) && (!to || r.to.includes(to.label)))
    ?? overview.relationships.find((r) => r.type === edge.type);
  const derived = detail?.edge.derived ?? edge.derived;
  const props = useMemo(() => Object.entries(detail?.edge.props ?? {}).filter(([, v]) => v != null && v !== ""), [detail]);
  const f = filter.trim().toLowerCase();
  const shown = props.filter(([k, v]) => !f || k.toLowerCase().includes(f) || fmt(v).toLowerCase().includes(f));

  const end = (role: string, n: KgNode | undefined, id: string) => (
    <button
      onClick={() => n && onOpenNode(n)}
      disabled={!n}
      title={n ? `Open ${n.name}` : id}
      className="flex w-full min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-left enabled:hover:bg-muted"
    >
      <span className="w-8 shrink-0 text-[11px] text-muted-foreground">{role}</span>
      <span className="size-2 shrink-0 rounded-full" style={{ background: colors.get(n?.label ?? "") ?? FALLBACK_COLOR }} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-medium">{n?.name ?? id}</span>
        <span className="block truncate text-[11px] text-muted-foreground">{n?.label ? `${n.label} · ` : ""}{id}</span>
      </span>
    </button>
  );

  return (
    <div className="flex h-full flex-col">
      <Header color="var(--primary)" kicker={`Relationship${derived ? " · derived" : ""}`} title={edge.type} onClose={onClose}>
        {rel?.means && <p className="text-xs text-muted-foreground">{rel.means}</p>}
        <div>
          {end("From", from, edge.source)}
          <div className="flex items-center gap-1 py-0.5 pl-12 text-[11px] text-muted-foreground"><ArrowDown className="size-3" />{edge.type}</div>
          {end("To", to, edge.target)}
        </div>
        {from && to && (
          <Button size="sm" variant="secondary" className="w-full" onClick={() => onOpenRelationship({ type: edge.type, a: from.label, b: to.label })}>
            <Columns2 /> <span className="truncate">All {from.label} → {edge.type} → {to.label} links</span>
          </Button>
        )}
      </Header>
      <div className="border-b px-3 py-2 text-xs font-medium">Properties{detail ? ` (${props.length})` : ""}</div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3 text-sm">
        {error ? <p className="text-xs text-destructive">{error}</p> : !detail ? <Loader2 className="size-4 animate-spin text-muted-foreground" /> : (
          <div className="space-y-2">
            {props.length === 0 && !detail.omitted?.length && <p className="text-xs text-muted-foreground">This relationship has no properties of its own.</p>}
            {props.length > 4 && <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter properties…" className="h-7" aria-label="Filter properties" />}
            <dl className="divide-y">
              {shown.map(([k, v]) => (
                <div key={k} className={cn("grid gap-2 py-1.5", isStructured(v) ? "grid-cols-1 gap-1" : "grid-cols-[7rem_minmax(0,1fr)]")}>
                  <dt className="truncate text-xs text-muted-foreground" title={k}>{k}</dt>
                  <dd className="min-w-0"><PropValue value={v} /></dd>
                </div>
              ))}
            </dl>
            {detail.omitted?.length ? <p className="text-[11px] text-muted-foreground">Too large to show here: {detail.omitted.join(", ")}.</p> : null}
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- node type

function TypePanel({ label, overview, colors, onClose, onOpenNode, onOpenRelationship }: { label: string; overview: KgOverview; colors: Map<string, string> } & DrawerActions) {
  const [tab, setTab] = useState<"links" | "nodes">("links");
  const info = overview.labels.find((l) => l.label === label);

  const links = useMemo(() => {
    const rows: { type: string; dir: "out" | "in"; other: string; count?: number; derived?: boolean; means?: string }[] = [];
    for (const r of overview.relationships) {
      if (r.from.includes(label)) r.to.forEach((o) => rows.push({ type: r.type, dir: "out", other: o, count: r.count, derived: r.derived, means: r.means }));
      if (r.to.includes(label)) r.from.forEach((o) => { if (!(o === label && r.from.includes(label) && r.to.includes(label))) rows.push({ type: r.type, dir: "in", other: o, count: r.count, derived: r.derived, means: r.means }); });
    }
    return rows;
  }, [overview, label]);

  return (
    <div className="flex h-full flex-col">
      <Header color={colors.get(label) ?? FALLBACK_COLOR} kicker={`Node type · ${layerName(overview, info?.layer ?? "other")} layer`} title={label} onClose={onClose}>
        <p className="text-xs text-muted-foreground"><span className="font-medium text-foreground tabular-nums">{(info?.count ?? 0).toLocaleString()}</span> nodes{info?.means ? ` · ${info.means}` : ""}</p>
        {info?.keyProps && (
          <div className="flex flex-wrap gap-1">
            {splitKeyProps(info.keyProps).map((k) => <span key={k} className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">{k}</span>)}
          </div>
        )}
      </Header>
      <Tabs value={tab} onChange={setTab} tabs={[{ key: "links", label: `Connections (${links.length})` }, { key: "nodes", label: "Nodes" }]} />
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {tab === "links" ? (
          <ul className="space-y-0.5">
            {links.length === 0 && <li className="text-xs text-muted-foreground">No relationships.</li>}
            {links.map((l) => (
              <li key={`${l.dir}${l.type}${l.other}`}>
                <button
                  onClick={() => onOpenRelationship({ type: l.type, a: label, b: l.other })}
                  title={l.means ?? "See these links side by side"}
                  className="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-xs hover:bg-muted"
                >
                  {l.dir === "out" ? <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" /> : <ArrowLeft className="size-3.5 shrink-0 text-muted-foreground" />}
                  <span className={cn("truncate font-medium", l.derived && "italic")}>{l.type}</span>
                  <span className="flex shrink-0 items-center gap-1 text-muted-foreground"><span className="size-1.5 rounded-full" style={{ background: colors.get(l.other) ?? FALLBACK_COLOR }} />{l.other}</span>
                  {l.count != null && <span className="ml-auto pl-1 tabular-nums text-muted-foreground">{l.count.toLocaleString()}</span>}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <NodeList label={label} onOpenNode={onOpenNode} />
        )}
      </div>
    </div>
  );
}

function NodeList({ label, onOpenNode }: { label: string; onOpenNode: (n: KgNode) => void }) {
  const [q, setQ] = useState("");
  const [page, setPage] = useState<{ nodes: KgNode[]; more: boolean } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const kgGet = useKgGet();

  useEffect(() => {
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      setLoading(true); setError(null);
      kgGet<KgNodePage>("nodes", { label, q: q.trim(), limit: 50 }, ctrl.signal)
        .then((p) => setPage({ nodes: p.nodes, more: p.hasMore }))
        .catch((e) => { if (!ctrl.signal.aborted) setError(e.message); })
        .finally(() => { if (!ctrl.signal.aborted) setLoading(false); });
    }, 250);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [label, q, kgGet]);

  const more = async () => {
    if (!page) return;
    setLoading(true);
    try {
      const p = await kgGet<KgNodePage>("nodes", { label, q: q.trim(), skip: page.nodes.length, limit: 50 });
      setPage({ nodes: [...page.nodes, ...p.nodes], more: p.hasMore });
    } catch (e) { setError(e instanceof Error ? e.message : "Request failed"); } finally { setLoading(false); }
  };

  return (
    <div className="space-y-2">
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Filter ${label} by name…`} className="h-7" aria-label="Filter nodes" />
      {error && <p className="text-xs text-destructive">{error}</p>}
      <ul className="space-y-0.5">
        {page?.nodes.map((n) => (
          <li key={n.id}>
            <button onClick={() => onOpenNode(n)} className="w-full rounded-md px-2 py-1.5 text-left hover:bg-muted">
              <div className="truncate text-xs font-medium">{n.name}</div>
              {n.summary && <div className="truncate text-[11px] text-muted-foreground">{n.summary}</div>}
            </button>
          </li>
        ))}
        {page && page.nodes.length === 0 && !loading && <li className="text-xs text-muted-foreground">No matches.</li>}
      </ul>
      {loading && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
      {page?.more && !loading && <Button size="xs" variant="secondary" className="w-full" onClick={more}>Load more</Button>}
    </div>
  );
}

// ---------------------------------------------------------------- code (new graph, read-only)

/** Source text of a node, as the server returns it (its own line numbers included). Long files load in chunks. */
function CodePanel({ id }: { id: string }) {
  const kgGet = useKgGet();
  const [chunks, setChunks] = useState<KgCode[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (start?: number, signal?: AbortSignal) => {
    setLoading(true); setError(null);
    try {
      const c = await kgGet<KgCode>("code", { id, start }, signal);
      setChunks((prev) => (start ? [...prev, c] : [c]));
    } catch (e) { if (!signal?.aborted) setError(e instanceof Error ? e.message : "Request failed"); } finally { if (!signal?.aborted) setLoading(false); }
  }, [id, kgGet]);

  useEffect(() => {
    const ctrl = new AbortController();
    void load(undefined, ctrl.signal);
    return () => ctrl.abort();
  }, [load]);

  const first = chunks[0], last = chunks[chunks.length - 1];
  return (
    <div className="space-y-2">
      {first && (
        <p className="break-all font-mono text-[11px] text-muted-foreground" title={first.path}>
          {first.path}
          {first.startLine != null && <span className="text-foreground">:{first.startLine}{last.endLine != null && last.endLine !== first.startLine ? `–${last.endLine}` : ""}</span>}
          {first.totalLines != null && <span> · {first.totalLines.toLocaleString()} lines</span>}
        </p>
      )}
      {first?.outline && <p className="text-[11px] text-muted-foreground">Structure of the file (outline), not the full source.</p>}
      {chunks.map((c, i) => (
        <pre key={i} tabIndex={0} aria-label="Source code" className="max-h-[60vh] overflow-auto rounded bg-muted/60 p-2 font-mono text-[11px] leading-snug whitespace-pre">{c.code}</pre>
      ))}
      {last?.note && <p className="text-[11px] text-muted-foreground">{last.note}</p>}
      {error && <p className="text-xs text-destructive">{error}</p>}
      {loading && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
      {last?.nextStartLine && !loading && <Button size="xs" variant="secondary" className="w-full" onClick={() => void load(last.nextStartLine ?? undefined)}>Load more</Button>}
    </div>
  );
}
