import { ArrowRight, CircleDashed, Construction, KeyRound } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { Panel, PanelBody, PanelHeader } from "@/components/ui/panel";
import { MODULES, type DevStatus } from "@/config/modules";

export function DevStatusBadge({ status }: { status: DevStatus }) {
  const tone = status === "In Development" ? "primary" : status === "Implemented" || status === "Tested" ? "success" : status === "Blocked" ? "danger" : "neutral";
  return <Badge tone={tone} icon={<Construction aria-hidden />}>{status}</Badge>;
}

/**
 * Professional preview for a module that is not built yet. States its
 * development phase and status plainly; never presents unbuilt features as
 * working.
 */
export function ModulePreview({ moduleId, children, previewTitle = "Preview", previewNote }: { moduleId: string; children?: ReactNode; previewTitle?: string; previewNote?: ReactNode }) {
  const m = MODULES[moduleId];
  if (!m) throw new Error(`Unknown module ${moduleId}`);
  return (
    <div className="animate-fade-up" data-testid="module-preview">
      <PageHeader
        eyebrow={`Phase ${m.phase}`}
        title={m.title}
        description={m.summary}
        actions={<DevStatusBadge status={m.status} />}
      />

      {children ? (
        <Panel className="mb-5">
          <PanelHeader
            title={previewTitle}
            description={previewNote ?? "A preview of how this module will look. Controls here are not functional yet."}
            action={<Badge tone="muted">Not yet functional</Badge>}
          />
          <PanelBody>{children}</PanelBody>
        </Panel>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel>
          <PanelHeader title="What's coming" description={`Planned for Phase ${m.phase} of the development roadmap.`} />
          <PanelBody>
            <ul className="space-y-2.5">
              {m.capabilities.map((c) => (
                <li key={c} className="flex gap-2.5 text-sm text-ink">
                  <CircleDashed className="mt-0.5 size-4 shrink-0 text-subtle" aria-hidden />
                  <span>{c}</span>
                </li>
              ))}
            </ul>
          </PanelBody>
        </Panel>
        <div className="space-y-5">
          {m.requirements?.length ? (
            <Panel>
              <PanelHeader title="Required before launch" icon={<KeyRound />} />
              <PanelBody>
                <ul className="space-y-2 text-sm text-muted">
                  {m.requirements.map((r) => <li key={r} className="border-l-2 border-line-strong pl-3">{r}</li>)}
                </ul>
              </PanelBody>
            </Panel>
          ) : null}
          {m.availableNow?.length ? (
            <Panel>
              <PanelHeader title="Available today" />
              <PanelBody className="space-y-1">
                {m.availableNow.map((a) => (
                  <Link key={a.href + a.label} href={a.href} className="group flex items-center justify-between gap-2 rounded-md px-2 py-2 text-sm font-medium text-primary-text hover:bg-surface-2">
                    {a.label}
                    <ArrowRight className="size-4 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden />
                  </Link>
                ))}
              </PanelBody>
            </Panel>
          ) : null}
        </div>
      </div>
    </div>
  );
}
