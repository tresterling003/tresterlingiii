"use client";

import { BarChart3, Table2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Panel, PanelBody, PanelHeader } from "@/components/ui/panel";
import { Segmented } from "@/components/ui/segmented";
import { cn } from "@/lib/utils";

export interface BarDatum {
  label: string;
  sublabel?: string;
  value: number;
}

/**
 * Horizontal bar list — single series, one hue (--chart-1), bars ≤ 20px with
 * a 4px rounded data-end and a square baseline, value printed at the tip.
 * Hover or keyboard focus shows a tooltip with the share of total.
 */
export function BarList({ data, unit, total }: { data: BarDatum[]; unit: string; total?: number }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const sum = total ?? data.reduce((n, d) => n + d.value, 0);
  return (
    <ul className="space-y-2.5">
      {data.map((d) => {
        const share = sum ? Math.round((d.value / sum) * 100) : 0;
        return (
          <li
            key={d.label}
            tabIndex={0}
            aria-label={`${d.label}: ${d.value} ${unit}${sum ? `, ${share}%` : ""}`}
            className="group relative grid grid-cols-[minmax(92px,34%)_1fr] items-center gap-3 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="min-w-0 text-[0.8125rem] leading-tight">
              <span className="block truncate font-medium text-ink">{d.label}</span>
              {d.sublabel ? <span className="block truncate text-[0.75rem] text-muted">{d.sublabel}</span> : null}
            </span>
            <span className="flex items-center gap-2">
              <span className="relative h-5 flex-1">
                <span
                  className="absolute inset-y-0 left-0 rounded-r-[4px] bg-chart-1 transition-[width,filter] duration-500 ease-out group-hover:brightness-110 group-focus-visible:brightness-110"
                  style={{ width: `${(d.value / max) * 100}%`, minWidth: d.value ? 3 : 0 }}
                />
              </span>
              <span className="w-8 shrink-0 text-right text-[0.8125rem] font-semibold tabular-nums text-ink">{d.value}</span>
            </span>
            <span
              role="tooltip"
              className="pointer-events-none absolute -top-9 left-[34%] z-10 hidden whitespace-nowrap rounded-md border border-line bg-surface px-2.5 py-1.5 text-[0.75rem] text-muted shadow-2 group-hover:block group-focus-visible:block"
            >
              <span className="mr-1.5 font-semibold text-ink">{d.value} {unit}</span>
              {d.label}{sum ? ` · ${share}%` : ""}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function DataTable({ data, unit }: { data: BarDatum[]; unit: string }) {
  return (
    <table className="w-full text-left text-sm">
      <thead className="border-b border-line text-[0.75rem] uppercase tracking-wide text-muted">
        <tr><th className="py-1.5 font-semibold">Category</th><th className="py-1.5 text-right font-semibold">{unit[0]!.toUpperCase() + unit.slice(1)}</th></tr>
      </thead>
      <tbody className="divide-y divide-line tabular-nums">
        {data.map((d) => (
          <tr key={d.label}><td className="py-1.5 text-ink">{d.label}{d.sublabel ? <span className="text-muted"> · {d.sublabel}</span> : null}</td><td className="py-1.5 text-right font-semibold text-ink">{d.value}</td></tr>
        ))}
      </tbody>
    </table>
  );
}

/** Chart panel with a chart/table toggle so every value is reachable without hovering. */
export function ChartPanel({ title, description, data, unit, footer, className }: { title: string; description?: string; data: BarDatum[]; unit: string; footer?: ReactNode; className?: string }) {
  const [mode, setMode] = useState<"chart" | "table">("chart");
  return (
    <Panel className={cn("flex flex-col", className)}>
      <PanelHeader
        title={title}
        description={description}
        action={
          <Segmented<"chart" | "table">
            size="sm"
            label={`${title} view`}
            value={mode}
            onChange={setMode}
            options={[{ id: "chart", label: "Chart", icon: <BarChart3 aria-hidden /> }, { id: "table", label: "Table", icon: <Table2 aria-hidden /> }]}
          />
        }
      />
      <PanelBody className="flex-1 pt-3">
        {data.length === 0 ? <p className="text-sm text-muted">No data yet.</p> : mode === "chart" ? <BarList data={data} unit={unit} /> : <DataTable data={data} unit={unit} />}
        {footer ? <div className="mt-4 border-t border-line pt-3 text-[0.75rem] text-subtle">{footer}</div> : null}
      </PanelBody>
    </Panel>
  );
}
