import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Panel({ className, ...props }: ComponentProps<"section">) {
  return <section className={cn("rounded-lg border border-line bg-surface shadow-1", className)} {...props} />;
}

export function PanelHeader({
  title, description, action, icon, className, id,
}: { title: ReactNode; description?: ReactNode; action?: ReactNode; icon?: ReactNode; className?: string; id?: string }) {
  return (
    <header className={cn("flex items-start justify-between gap-3 px-4 pt-4 pb-3 sm:px-5", className)}>
      <div className="flex min-w-0 items-start gap-2.5">
        {icon ? <span className="mt-0.5 text-primary-text [&_svg]:size-[18px]">{icon}</span> : null}
        <div className="min-w-0">
          <h2 id={id} className="font-display text-[1.0625rem] uppercase tracking-[0.03em] text-ink">{title}</h2>
          {description ? <p className="mt-0.5 text-[0.8125rem] text-muted">{description}</p> : null}
        </div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  );
}

export function PanelBody({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("px-4 pb-4 sm:px-5 sm:pb-5", className)} {...props} />;
}

export function Divider({ className }: { className?: string }) {
  return <hr className={cn("border-line", className)} />;
}
