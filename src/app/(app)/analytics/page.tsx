"use client";

import { ArrowDownRight, ArrowUpRight, BarChart3, Code2, Info } from "lucide-react";
import { useState } from "react";
import { AreaChart, BarList } from "@/components/app/charts";
import { EmptyState, ErrorState, PageHeader, Panel, PanelHeader, Skeleton } from "@/components/app/page-bits";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/controls";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/menus";
import { useWsQuery } from "@/lib/session";
import type { Analytics, Project } from "@/lib/types";
import { cn, formatDuration, formatNumber, formatPercent } from "@/lib/utils";

const METRICS = {
  views: { label: "Views", get: (d: Analytics["series"][number]) => d.views, fmt: (v: number) => formatNumber(v, true) },
  watch: { label: "Watch hours", get: (d: Analytics["series"][number]) => d.watch_hours, fmt: (v: number) => `${v.toFixed(v < 10 ? 1 : 0)}h` },
  completions: { label: "Completions", get: (d: Analytics["series"][number]) => d.completions, fmt: (v: number) => formatNumber(v, true) },
} as const;

function delta(cur: number, prev: number) {
  if (!prev) return null;
  return (cur - prev) / prev;
}

export default function AnalyticsPage() {
  const [days, setDays] = useState("30");
  const [project, setProject] = useState("all");
  const [metric, setMetric] = useState<keyof typeof METRICS>("views");
  const projects = useWsQuery<Project[]>(["projects", "all"], "/projects");
  const { data, error, isLoading, refetch } = useWsQuery<Analytics>(["analytics", days, project], `/analytics?days=${days}${project !== "all" ? `&project_id=${project}` : ""}`);

  return (
    <>
      <PageHeader
        title="Analytics"
        description="Views, watch time and completion for approved exports. Data arrives from your players or platforms through the ingestion API."
        actions={
          <>
            <Select value={project} onValueChange={setProject}>
              <SelectTrigger className="w-52" aria-label="Project">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All projects</SelectItem>
                {projects.data?.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={days} onValueChange={setDays}>
              <SelectTrigger className="w-36" aria-label="Date range">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="7">Last 7 days</SelectItem>
                <SelectItem value="30">Last 30 days</SelectItem>
                <SelectItem value="90">Last 90 days</SelectItem>
              </SelectContent>
            </Select>
          </>
        }
      />

      {error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : isLoading || !data ? (
        <div className="space-y-4">
          <Skeleton className="h-24" />
          <Skeleton className="h-72" />
        </div>
      ) : data.total_events === 0 ? (
        <>
          <EmptyState icon={BarChart3} title="No analytics yet" description="Once approved exports are published, send playback events to the ingestion API. See the integration snippet below." />
          <IngestSnippet />
        </>
      ) : (
        <div className="space-y-4">
          {data.contains_demo_data && (
            <div className="flex items-center gap-2.5 rounded-xl border border-blue/25 bg-blue/[0.06] px-4 py-2.5 text-[13px]">
              <Info className="size-4 shrink-0 text-blue" />
              This workspace contains <b>seeded demo analytics</b> so you can explore the dashboard. They are labelled <code className="font-mono text-xs">source=demo</code> and are not real audience data.
            </div>
          )}
          <div className="grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
            <Kpi label="Views" value={formatNumber(data.totals.views)} d={delta(data.totals.views, data.previous.views)} />
            <Kpi label="Watch time" value={`${(data.totals.watch_seconds / 3600).toFixed(1)} h`} d={delta(data.totals.watch_seconds, data.previous.watch_seconds)} />
            <Kpi label="Avg. watch time" value={formatDuration(data.totals.avg_watch_seconds)} d={delta(data.totals.avg_watch_seconds, data.previous.avg_watch_seconds)} />
            <Kpi label="Completion rate" value={formatPercent(data.totals.completion_rate, 1)} d={delta(data.totals.completion_rate, data.previous.completion_rate)} />
          </div>

          <div className="grid gap-4 lg:grid-cols-12">
            <Panel className="lg:col-span-8">
              <PanelHeader
                title="Performance over time"
                actions={
                  <Tabs value={metric} onValueChange={(v) => setMetric(v as keyof typeof METRICS)}>
                    <TabsList className="border-0">
                      {Object.entries(METRICS).map(([k, m]) => (
                        <TabsTrigger key={k} value={k} aria-controls={undefined} className="h-7 rounded-md border-0 px-2.5 text-[13px] data-[state=active]:bg-surface-3">
                          {m.label}
                        </TabsTrigger>
                      ))}
                    </TabsList>
                  </Tabs>
                }
              />
              <div className="p-5">
                <AreaChart
                  ariaLabel={`${METRICS[metric].label} per day for the last ${data.days} days`}
                  data={data.series.map((d) => ({ label: d.date.slice(5), value: METRICS[metric].get(d) }))}
                  format={METRICS[metric].fmt}
                  height={240}
                />
              </div>
            </Panel>
            <div className="space-y-4 lg:col-span-4">
              <Panel>
                <PanelHeader title="Platforms" />
                <div className="p-5">
                  <BarList items={data.platforms.map((p) => ({ label: p.platform, value: p.views }))} format={(v) => formatNumber(v)} />
                </div>
              </Panel>
              <Panel>
                <PanelHeader title="Top countries" />
                <div className="p-5">
                  <BarList tone="bg-blue" items={data.countries.slice(0, 6).map((c) => ({ label: c.country, value: c.views }))} format={(v) => formatNumber(v)} />
                </div>
              </Panel>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel>
              <PanelHeader title="Top exports" />
              <Table
                head={["Clip", "Views", "Avg watch", "Completion"]}
                rows={data.top_exports.map((e) => [
                  <span key="t" className="block min-w-0">
                    <span className="block truncate font-medium">{e.clip_title}</span>
                    <span className="block truncate text-xs text-muted">{e.project_name}</span>
                  </span>,
                  formatNumber(e.views),
                  formatDuration(e.avg_watch_seconds),
                  formatPercent(e.completion_rate, 0),
                ])}
              />
            </Panel>
            <Panel>
              <PanelHeader title="Project performance" />
              <Table
                head={["Project", "Views", "Watch hrs", "Completion"]}
                rows={data.projects.map((p) => [<span key="n" className="block truncate font-medium">{p.name}</span>, formatNumber(p.views), p.watch_hours.toFixed(1), formatPercent(p.completion_rate, 0)])}
              />
            </Panel>
          </div>
          <IngestSnippet />
        </div>
      )}
    </>
  );
}

function Kpi({ label, value, d }: { label: string; value: string; d: number | null }) {
  return (
    <div className="bg-surface px-5 py-4">
      <div className="text-xs text-muted">{label}</div>
      <div className="tabular mt-1 text-2xl font-semibold tracking-tight">{value}</div>
      <div className={cn("tabular mt-1 flex items-center gap-1 text-xs", d == null ? "text-subtle" : d >= 0 ? "text-success" : "text-danger")}>
        {d == null ? (
          "No prior period"
        ) : (
          <>
            {d >= 0 ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
            {Math.abs(d * 100).toFixed(0)}% vs previous period
          </>
        )}
      </div>
    </div>
  );
}

function Table({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) {
  if (!rows.length) return <p className="px-5 py-8 text-center text-[13px] text-muted">No data in this range.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[13px]">
        <thead>
          <tr className="border-b border-border text-xs text-subtle">
            {head.map((h, i) => (
              <th key={h} scope="col" className={cn("px-5 py-2.5 font-medium", i === 0 ? "text-left" : "text-right")}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((r, i) => (
            <tr key={i} className="hover:bg-surface-2/40">
              {r.map((c, j) => (
                <td key={j} className={cn("px-5 py-3", j === 0 ? "max-w-[18rem] text-left" : "tabular text-right")}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function IngestSnippet() {
  return (
    <Panel className="mt-4">
      <PanelHeader title="Send playback events" description="Create an API key in Settings, then POST batches from your player, CDN logs or platform exports." actions={<Badge tone="neutral"><Code2 className="size-3" /> REST</Badge>} />
      <pre className="overflow-x-auto p-5 font-mono text-xs leading-relaxed text-muted">{`curl -X POST http://localhost:3000/api/v1/analytics/events \\
  -H "X-API-Key: cf_xxxxxxxx_..." -H "Content-Type: application/json" \\
  -d '{"events":[{"export_id":"<export id>","event_type":"view","watch_seconds":12.4,"country":"US","platform":"web"},
                 {"export_id":"<export id>","event_type":"completion"}]}'`}</pre>
    </Panel>
  );
}
