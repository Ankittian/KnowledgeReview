"use client";

import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { Network, Search, Trash2, Workflow, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { KgEdge, KgGraph, KgNode } from "@/lib/kg/types";
import { FALLBACK_COLOR, truncate, useKgGet } from "./api";
import { cn } from "@/lib/utils";
import { usePanZoom } from "./usePanZoom";
import { ZoomControls } from "./ZoomControls";

export interface ExploreHandle {
  add: (n: KgNode) => void;
  expand: (id: string, rel?: string, dir?: "in" | "out") => Promise<void>;
}

const W = 1000, H = 640;
/** Last meaningful part of a qualified name ("SpectrumERP.masterdata.UnitMaster" -> "UnitMaster", "frmX.vb" stays). */
function tailName(name: string) {
  const t = name.replace(/^[A-Za-z]{1,5}:/, "").split("/").filter(Boolean).pop() ?? name, d = t.split(".");
  return d.length > 1 && d[d.length - 1].length > 4 ? d[d.length - 1] : t;
}
/** Elbow connector between two boxes: leaves the right edge of the left one and enters the left edge of the right one. */
function treePath(a: { x: number; y: number }, b: { x: number; y: number }) {
  const [l, r] = a.x <= b.x ? [a, b] : [b, a], x1 = l.x + 65, x2 = r.x - 65, mx = (x1 + x2) / 2;
  return x2 <= x1 ? `M${l.x} ${l.y}C${l.x + 90} ${l.y} ${r.x + 90} ${r.y} ${r.x} ${r.y}` : `M${x1} ${l.y}C${mx} ${l.y} ${mx} ${r.y} ${x2} ${r.y}`;
}
interface Pos { x: number; y: number; vx: number; vy: number; fixed?: boolean }

/** Free-form neighbourhood graph: add nodes, double-click (or use the drawer) to expand, drag to arrange, click a link for its properties. */
export function ExploreView({
  ref,
  colors,
  selectedId,
  selectedEdgeId,
  onSelectNode,
  onSelectEdge,
  onError,
  onBusy,
}: {
  ref: React.Ref<ExploreHandle>;
  colors: Map<string, string>;
  selectedId: string | null;
  selectedEdgeId: string | null;
  onSelectNode: (n: KgNode) => void;
  onSelectEdge: (e: KgEdge, source?: KgNode, target?: KgNode) => void;
  onError: (msg: string) => void;
  onBusy: (busy: boolean) => void;
}) {
  const pz = usePanZoom();
  const [nodes, setNodes] = useState<Map<string, KgNode>>(new Map());
  const [edges, setEdges] = useState<Map<string, KgEdge>>(new Map());
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [hover, setHover] = useState<string | null>(null);
  const [, frame] = useState(0);
  const pos = useRef(new Map<string, Pos>());
  const edgesRef = useRef(edges);
  const alpha = useRef(0);
  const raf = useRef<number | null>(null);
  const drag = useRef<{ id: string; sx: number; sy: number; moved: boolean } | null>(null);
  const edgeDown = useRef<{ id: string; sx: number; sy: number } | null>(null);
  const [hoverEdge, setHoverEdge] = useState<string | null>(null);
  // Nodes brought in by the latest expand (e.g. a relationship row in the drawer) glow for a few seconds.
  const [glow, setGlow] = useState<Set<string>>(new Set());
  // Filter within the nodes on the canvas: matches stay bright, the rest dim (name, type or id; every word must match).
  // Layout: free-form force network, or a tree (first node on top, neighbours level by level below it).
  const [layout, setLayout] = useState<"network" | "tree">("network");
  const layoutRef = useRef(layout);
  const treeTarget = useRef(new Map<string, { x: number; y: number }>());
  const [find, setFind] = useState("");
  const [findIdx, setFindIdx] = useState(0);
  const jumped = useRef(false);
  const glowTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ---- small dependency-free force simulation ----
  const step = useCallback(() => {
    const P = pos.current, ids = [...P.keys()], a = alpha.current;
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const p = P.get(ids[i])!, q = P.get(ids[j])!;
      let dx = p.x - q.x, dy = p.y - q.y, d2 = dx * dx + dy * dy;
      if (d2 < 1) { dx = Math.random() - 0.5; dy = Math.random() - 0.5; d2 = 1; }
      if (d2 > 160000) continue;
      const d = Math.sqrt(d2), f = (2600 / d2) * a;
      p.vx += (dx / d) * f; p.vy += (dy / d) * f; q.vx -= (dx / d) * f; q.vy -= (dy / d) * f;
    }
    for (const e of edgesRef.current.values()) {
      const s = P.get(e.source), t = P.get(e.target);
      if (!s || !t) continue;
      const dx = t.x - s.x, dy = t.y - s.y, d = Math.sqrt(dx * dx + dy * dy) || 1, f = (d - 120) * 0.04 * a;
      s.vx += (dx / d) * f; s.vy += (dy / d) * f; t.vx -= (dx / d) * f; t.vy -= (dy / d) * f;
    }
    if (layoutRef.current === "tree") {
      for (const [id, p] of P) {
        const t = treeTarget.current.get(id);
        if (t && !p.fixed) { p.x += (t.x - p.x) * 0.2; p.y += (t.y - p.y) * 0.2; }
        p.vx = p.vy = 0;
      }
      alpha.current *= 0.97;
      return;
    }
    for (const p of P.values()) {
      p.vx += (W / 2 - p.x) * 0.003 * a; p.vy += (H / 2 - p.y) * 0.003 * a;
      if (!p.fixed) { p.x += p.vx; p.y += p.vy; }
      p.vx *= 0.6; p.vy *= 0.6;
    }
    alpha.current *= 0.97;
  }, []);
  const kick = useCallback((a = 1) => {
    alpha.current = Math.max(alpha.current, a);
    if (raf.current != null) return;
    const loop = () => {
      step(); frame((n) => n + 1);
      raf.current = alpha.current > 0.02 ? requestAnimationFrame(loop) : null;
    };
    raf.current = requestAnimationFrame(loop);
  }, [step]);
  useEffect(() => () => { if (raf.current != null) cancelAnimationFrame(raf.current); raf.current = null; if (glowTimer.current) clearTimeout(glowTimer.current); }, []);

  // Tidy tree: breadth-first from the first node over links in either direction; leaves take consecutive slots and
  // every parent sits centred over its children. Separate pieces of the graph become further trees side by side.
  useEffect(() => {
    layoutRef.current = layout;
    if (layout !== "tree") { kick(0.4); return; } // back to the network: let the forces take over again
    const ids = [...nodes.keys()].filter((id) => pos.current.has(id));
    const adj = new Map<string, string[]>(ids.map((id) => [id, []]));
    edges.forEach((e) => { adj.get(e.source)?.push(e.target); adj.get(e.target)?.push(e.source); });
    const seen = new Set<string>(), kids = new Map<string, string[]>(), roots: string[] = [];
    for (const r of ids) {
      if (seen.has(r)) continue;
      roots.push(r); seen.add(r);
      const q = [r];
      for (let i = 0; i < q.length; i++) for (const n of adj.get(q[i]) ?? []) if (adj.has(n) && !seen.has(n)) { seen.add(n); q.push(n); kids.set(q[i], [...(kids.get(q[i]) ?? []), n]); }
    }
    // Left-to-right: one column per level, one row per leaf; the whole tree is then fitted into the view.
    const COLW = 200, ROWH = 46, out = new Map<string, { x: number; y: number }>();
    let slot = 0;
    const place = (id: string, depth: number): number => {
      const c = kids.get(id) ?? [];
      const y = c.length ? c.map((k) => place(k, depth + 1)).reduce((u, v) => u + v, 0) / c.length : slot++ * ROWH;
      out.set(id, { x: depth * COLW, y });
      return y;
    };
    roots.forEach((r) => { place(r, 0); slot += 1; });
    if (out.size) {
      const xs = [...out.values()].map((t) => t.x), ys = [...out.values()].map((t) => t.y);
      pz.fitTo(Math.min(...xs) - 80, Math.min(...ys) - 30, Math.max(...xs) + 80, Math.max(...ys) + 30, W, H);
    }
    treeTarget.current = out;
    kick(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, nodes, edges, kick]);

  const merge = useCallback((g: Pick<KgGraph, "nodes" | "edges">, near?: string) => {
    const origin = near ? pos.current.get(near) : undefined;
    for (const n of g.nodes) if (!pos.current.has(n.id)) {
      const ang = Math.random() * Math.PI * 2, r = origin ? 70 : pos.current.size ? 220 : 0;
      pos.current.set(n.id, { x: (origin?.x ?? W / 2) + Math.cos(ang) * r, y: (origin?.y ?? H / 2) + Math.sin(ang) * r, vx: 0, vy: 0 });
    }
    setNodes((prev) => { const m = new Map(prev); g.nodes.forEach((n) => m.set(n.id, { ...m.get(n.id), ...n })); return m; });
    setEdges((prev) => { const m = new Map(prev); g.edges.forEach((e) => m.set(e.id, e)); edgesRef.current = m; return m; });
    kick(1);
  }, [kick]);

  const kgGet = useKgGet();
  const expand = useCallback(async (id: string, rel?: string, dir?: "in" | "out") => {
    onBusy(true);
    try {
      const g = await kgGet<KgGraph>("expand", { id, rel, dir, limit: 25 });
      merge(g, id);
      setGlow(new Set(g.nodes.map((n) => n.id).filter((nid) => nid !== id)));
      if (glowTimer.current) clearTimeout(glowTimer.current);
      glowTimer.current = setTimeout(() => setGlow(new Set()), 2000);
      if (g.truncated) onError("Showing the first 25 neighbours. Pick a single relationship in the drawer to narrow it.");
    } catch (e) { onError(e instanceof Error ? e.message : "Request failed"); } finally { onBusy(false); }
  }, [merge, onBusy, onError, kgGet]);

  useImperativeHandle(ref, () => ({ add: (n) => merge({ nodes: [n], edges: [] }), expand }), [merge, expand]);

  const clear = () => { pos.current.clear(); edgesRef.current = new Map(); setNodes(new Map()); setEdges(new Map()); setHidden(new Set()); pz.reset(); };

  // ---- node dragging (pointer capture on the node group) ----
  const nodeDown = (e: React.PointerEvent<SVGGElement>, id: string) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id, sx: e.clientX, sy: e.clientY, moved: false };
    pos.current.get(id)!.fixed = true;
  };
  const nodeMove = (e: React.PointerEvent<SVGGElement>) => {
    const d = drag.current;
    if (!d) return;
    if (Math.abs(e.clientX - d.sx) + Math.abs(e.clientY - d.sy) > 3) d.moved = true;
    if (!d.moved) return;
    const g = pz.toGraph(e.clientX, e.clientY), p = pos.current.get(d.id)!;
    p.x = g.x; p.y = g.y;
    kick(0.25);
  };
  const nodeUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const p = pos.current.get(d.id);
    if (p) p.fixed = false;
    if (!d.moved) { const n = nodes.get(d.id); if (n) onSelectNode(n); }
  };

  const legend = useMemo(() => {
    const m = new Map<string, number>();
    nodes.forEach((n) => m.set(n.label, (m.get(n.label) ?? 0) + 1));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [nodes]);
  const visible = (id: string) => { const n = nodes.get(id); return !!n && !hidden.has(n.label) && pos.current.has(id); };
  const shownEdges = [...edges.values()].filter((e) => visible(e.source) && visible(e.target));
  const focus = hover ?? selectedId;
  const linked = useMemo(() => {
    if (!focus || !nodes.has(focus)) return null;
    const s = new Set([focus]);
    edges.forEach((e) => { if (e.source === focus) s.add(e.target); if (e.target === focus) s.add(e.source); });
    return s;
  }, [focus, edges, nodes]);
  const matches = useMemo(() => {
    const words = find.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return null;
    return [...nodes.values()].filter((n) => {
      if (hidden.has(n.label) || !pos.current.has(n.id)) return false;
      const hay = `${n.name} ${n.label} ${n.id}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    }).map((n) => n.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [find, nodes, hidden]);
  const matchSet = useMemo(() => (matches ? new Set(matches) : null), [matches]);
  const goTo = (i: number) => {
    if (!matches?.length) return;
    const k = (i + matches.length) % matches.length, p = pos.current.get(matches[k]);
    setFindIdx(k);
    if (p) pz.centerOn(p.x, p.y, W, H);
  };
  const edgeLabels = pz.t.k > 0.8 && shownEdges.length <= 150;

  // A link is clicked when the pointer goes down and up on it without moving (the background pans otherwise).
  const linkDown = (e: React.PointerEvent<SVGElement>, id: string) => { e.stopPropagation(); edgeDown.current = { id, sx: e.clientX, sy: e.clientY }; };
  const linkUp = (e: React.PointerEvent<SVGElement>, edge: KgEdge) => {
    const d = edgeDown.current;
    edgeDown.current = null;
    if (d?.id === edge.id && Math.abs(e.clientX - d.sx) + Math.abs(e.clientY - d.sy) <= 4) onSelectEdge(edge, nodes.get(edge.source), nodes.get(edge.target));
  };

  return (
    <div className="relative h-full w-full">
      {legend.length > 0 && (
        <div className="absolute top-3 left-3 z-10 flex max-w-[70%] flex-wrap gap-1">
          {legend.map(([label, n]) => {
            const off = hidden.has(label);
            return (
              <button
                key={label}
                onClick={() => setHidden((h) => { const s = new Set(h); if (off) s.delete(label); else s.add(label); return s; })}
                className={`flex items-center gap-1.5 rounded-full bg-card px-2 py-0.5 text-xs shadow-sm ring-1 ring-border ${off ? "opacity-40 line-through" : ""}`}
                title={off ? "Show this type" : "Hide this type"}
              >
                <span className="size-2 rounded-full" style={{ background: colors.get(label) ?? FALLBACK_COLOR }} />
                {label} <span className="text-muted-foreground tabular-nums">{n}</span>
              </button>
            );
          })}
        </div>
      )}
      {nodes.size > 0 && (
        <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5">
          <div role="group" aria-label="Layout" className="flex rounded-lg bg-muted p-0.5">
            {([["network", "Network", Network], ["tree", "Tree", Workflow]] as const).map(([k, label, Icon]) => (
              <button
                key={k}
                onClick={() => setLayout(k)}
                aria-pressed={layout === k}
                title={k === "tree" ? "Arrange as a tree from the first node" : "Free-form network"}
                className={cn("flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors", layout === k ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}
              >
                <Icon className="size-3.5" /> {label}
              </button>
            ))}
          </div>
          <Button size="sm" variant="outline" onClick={clear}><Trash2 /> Clear</Button>
        </div>
      )}
      {nodes.size > 0 && (
        <div className="absolute bottom-3 left-3 z-10 w-64">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={find}
            onChange={(e) => { setFind(e.target.value); setFindIdx(0); jumped.current = false; }}
            onKeyDown={(e) => {
              if (e.key === "Enter") { e.preventDefault(); goTo(!jumped.current ? 0 : e.shiftKey ? findIdx - 1 : findIdx + 1); jumped.current = true; }
              else if (e.key === "Escape") { setFind(""); }
            }}
            placeholder="Find in these nodes…"
            aria-label="Find in these nodes"
            className="h-7 bg-card pr-14 pl-8"
          />
          {matches && (
            <span className="absolute top-1/2 right-7 -translate-y-1/2 text-[11px] text-muted-foreground tabular-nums">{matches.length ? `${findIdx + 1}/${matches.length}` : "0"}</span>
          )}
          {find && <button aria-label="Clear find" onClick={() => setFind("")} className="absolute top-1/2 right-1.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"><X className="size-3.5" /></button>}
        </div>
      )}
      {nodes.size === 0 && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center p-6 text-center">
          <div className="max-w-sm text-sm text-muted-foreground">
            <p className="font-medium text-foreground">Nothing here yet</p>
            <p className="mt-1">Search for a node in the toolbar, or open any node and choose <b>Explore from here</b>. Double-click a node to expand its neighbours; drag to arrange.</p>
          </div>
        </div>
      )}
      <svg ref={pz.svgRef} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" className="h-full w-full cursor-grab touch-none select-none active:cursor-grabbing" {...pz.bind}>
        <defs>
          <style>{`@keyframes kg-glow{0%,100%{r:10px;opacity:.9}50%{r:20px;opacity:.15}}.kg-glow{animation:kg-glow 1.1s ease-in-out infinite;filter:drop-shadow(0 0 6px currentColor)}`}</style>
          <marker id="kg-explore-arrow" viewBox="0 0 10 10" refX="19" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0 0 10 5 0 10z" className="fill-muted-foreground" />
          </marker>
        </defs>
        <g transform={pz.transform}>
          {shownEdges.map((e) => {
            const s = pos.current.get(e.source)!, t = pos.current.get(e.target)!;
            const picked = e.id === selectedEdgeId || e.id === hoverEdge;
            const on = picked || (!!linked && (e.source === focus || e.target === focus));
            return (
              <g key={e.id} opacity={matchSet ? (matchSet.has(e.source) && matchSet.has(e.target) ? 1 : 0.06) : linked && !on ? 0.12 : 1}>
                {layout === "tree" ? (
                  <path d={treePath(s, t)} fill="none" strokeWidth={e.id === selectedEdgeId ? 2.6 : on ? 2 : 1.3} strokeDasharray={e.derived ? "4 3" : undefined} className={on ? "stroke-primary" : "stroke-slate-500/70"} />
                ) : (
                  <line x1={s.x} y1={s.y} x2={t.x} y2={t.y} strokeWidth={e.id === selectedEdgeId ? 2.6 : on ? 1.8 : 1} strokeDasharray={e.derived ? "4 3" : undefined} markerEnd="url(#kg-explore-arrow)" className={on ? "stroke-primary" : "stroke-muted-foreground/60"} />
                )}
                {/* Wide transparent hit area so a thin link is easy to click */}
                <path
                  d={layout === "tree" ? treePath(s, t) : `M${s.x} ${s.y}L${t.x} ${t.y}`}
                  fill="none" stroke="transparent" strokeWidth={10}
                  className="cursor-pointer"
                  onPointerDown={(ev) => linkDown(ev, e.id)}
                  onPointerUp={(ev) => linkUp(ev, e)}
                  onPointerEnter={() => setHoverEdge(e.id)}
                  onPointerLeave={() => setHoverEdge(null)}
                >
                  <title>{`${e.type}: click for its properties`}</title>
                </path>
                {(edgeLabels || on) && (
                  <text x={(s.x + t.x) / 2} y={(s.y + t.y) / 2} textAnchor="middle" dy="0.35em" paintOrder="stroke" strokeWidth={3} className="pointer-events-none fill-muted-foreground stroke-card text-[8px]">{e.type}</text>
                )}
              </g>
            );
          })}
          {[...nodes.values()].filter((n) => visible(n.id)).map((n) => {
            const p = pos.current.get(n.id)!;
            const sel = n.id === selectedId;
            return (
              <g
                key={n.id}
                transform={`translate(${p.x} ${p.y})`}
                className="cursor-pointer"
                opacity={matchSet ? (matchSet.has(n.id) ? 1 : 0.12) : linked && !linked.has(n.id) ? 0.25 : 1}
                onPointerDown={(e) => nodeDown(e, n.id)}
                onPointerMove={nodeMove}
                onPointerUp={nodeUp}
                onPointerEnter={() => setHover(n.id)}
                onPointerLeave={() => setHover(null)}
                onDoubleClick={() => void expand(n.id)}
              >
                <title>{`${n.label}: ${n.name}`}</title>
                {layout === "tree" ? (
                  <>
                    {matchSet?.has(n.id) && <rect x={-70} y={-22} width={140} height={44} rx={8} fill="none" strokeWidth={2.5} className={cn("stroke-primary", matches?.[findIdx] === n.id ? "opacity-100" : "opacity-50")} />}
                    {glow.has(n.id) && <rect x={-66} y={-18} width={132} height={36} rx={6} fill="none" strokeWidth={3} className="kg-glow stroke-primary" />}
                    <rect x={-65} y={-17} width={130} height={34} rx={5} fill={colors.get(n.label) ?? FALLBACK_COLOR} strokeWidth={sel ? 3 : 0} className="stroke-foreground" />
                    <text textAnchor="middle" dy="0.35em" className="pointer-events-none fill-white text-[10px] font-medium">{truncate(tailName(n.name), 20)}</text>
                  </>
                ) : (<>
                {matchSet?.has(n.id) && <circle r={14} fill="none" strokeWidth={2.5} className={cn("stroke-primary", matches?.[findIdx] === n.id ? "opacity-100" : "opacity-50")} />}
                {glow.has(n.id) && <circle r={8} fill="none" strokeWidth={3} className="kg-glow stroke-primary" />}
                <circle r={sel ? 11 : 8} fill={colors.get(n.label) ?? FALLBACK_COLOR} strokeWidth={sel ? 3 : 1.5} className={sel ? "stroke-foreground" : "stroke-card"} />
                <text y={21} textAnchor="middle" paintOrder="stroke" strokeWidth={3} className="fill-foreground stroke-card text-[10px]">{truncate(n.name, 26)}</text>
                </>)}
              </g>
            );
          })}
        </g>
      </svg>
      <ZoomControls onIn={() => pz.zoomBy(1.25)} onOut={() => pz.zoomBy(0.8)} onReset={pz.reset} />
    </div>
  );
}
