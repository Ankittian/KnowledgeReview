import type { Metadata } from "next";
import { GraphExplorer } from "@/components/admin/graph/GraphExplorer";
import { kgConfigured, kgGraphName } from "@/lib/kg/client";

export const metadata: Metadata = { title: "Knowledge graph" };

export default async function GraphPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { graph } = await searchParams;
  const newAvailable = kgConfigured("new");
  const value = Array.isArray(graph) ? graph[0] : graph;
  // SpectrumERP-new is the default when configured; `?graph=old` selects the original graph.
  const selected = value === "old" ? "old" : value === "new" || newAvailable ? kgGraphName("new") : kgGraphName(value);
  return <GraphExplorer graph={selected} newAvailable={newAvailable} />;
}
