"use client";

import { Check } from "lucide-react";
import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const control =
  "w-full rounded-md border border-line-strong bg-surface px-3 text-[0.9375rem] text-ink placeholder:text-subtle transition-[border-color,box-shadow] duration-150 focus:border-ring focus:outline-none focus:ring-3 focus:ring-ring/20 disabled:bg-surface-2 disabled:text-muted aria-invalid:border-danger aria-invalid:focus:ring-danger/20";

export function Field({
  label, hint, error, optional, children, className, htmlFor, badge,
}: { label: string; hint?: ReactNode; error?: string; optional?: boolean; children: ReactNode; className?: string; htmlFor: string; badge?: ReactNode }) {
  return (
    <div className={cn("min-w-0", className)}>
      <div className="mb-1.5 flex items-center gap-2">
        <label htmlFor={htmlFor} className="text-[0.8125rem] font-semibold text-ink">{label}</label>
        {optional ? <span className="text-[0.75rem] text-subtle">Optional</span> : null}
        {badge}
      </div>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} role="alert" className="mt-1.5 text-[0.8125rem] font-medium text-danger">{error}</p>
      ) : hint ? (
        <p id={`${htmlFor}-hint`} className="mt-1.5 text-[0.8125rem] text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export function Input({ className, invalid, suffix, ...props }: ComponentProps<"input"> & { invalid?: boolean; suffix?: string }) {
  const describedBy = props.id ? (invalid ? `${props.id}-error` : `${props.id}-hint`) : undefined;
  if (suffix) {
    return (
      <div className="relative">
        <input aria-invalid={invalid || undefined} aria-describedby={describedBy} className={cn(control, "h-10 pr-12", className)} {...props} />
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[0.8125rem] text-subtle">{suffix}</span>
      </div>
    );
  }
  return <input aria-invalid={invalid || undefined} aria-describedby={describedBy} className={cn(control, "h-10", className)} {...props} />;
}

export function Textarea({ className, invalid, ...props }: ComponentProps<"textarea"> & { invalid?: boolean }) {
  const describedBy = props.id ? (invalid ? `${props.id}-error` : `${props.id}-hint`) : undefined;
  return <textarea aria-invalid={invalid || undefined} aria-describedby={describedBy} className={cn(control, "min-h-[88px] py-2 leading-relaxed", className)} {...props} />;
}

export function Select({ className, invalid, children, ...props }: ComponentProps<"select"> & { invalid?: boolean }) {
  const describedBy = props.id ? (invalid ? `${props.id}-error` : `${props.id}-hint`) : undefined;
  return (
    <select
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      className={cn(control, "h-10 appearance-none bg-[length:16px] bg-[right_10px_center] bg-no-repeat pr-9", className)}
      style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23778196' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")" }}
      {...props}
    >
      {children}
    </select>
  );
}

/** Multi-select chips (e.g. preferred divisions). */
export function ChipGroup<T extends string>({
  options, value, onChange, label,
}: { options: { id: T; label: string }[]; value: T[]; onChange: (v: T[]) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => {
        const on = value.includes(o.id);
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((v) => v !== o.id) : [...value, o.id])}
            className={cn(
              "inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-sm font-medium transition-colors",
              on ? "border-primary bg-primary-soft text-primary-soft-fg" : "border-line-strong bg-surface text-ink hover:bg-surface-3",
            )}
          >
            {on ? <Check className="size-3.5" aria-hidden /> : null}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Switch({ checked, onChange, label, description, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: ReactNode; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <label htmlFor={id} className="text-sm font-medium text-ink">{label}</label>
        {description ? <p className="text-[0.8125rem] text-muted">{description}</p> : null}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative mt-0.5 inline-flex h-6 w-10 shrink-0 items-center rounded-full border transition-colors disabled:opacity-50",
          checked ? "border-primary bg-primary" : "border-line-strong bg-surface-3",
        )}
      >
        <span className={cn("inline-block size-4.5 rounded-full bg-white shadow transition-transform", checked ? "translate-x-[18px]" : "translate-x-[3px]")} />
      </button>
    </div>
  );
}

export function Checkbox({ checked, onChange, label, description, id }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; description?: ReactNode; id: string }) {
  return (
    <label htmlFor={id} className="flex cursor-pointer items-start gap-3">
      <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-[var(--primary)]" />
      <span className="min-w-0">
        <span className="text-sm font-medium text-ink">{label}</span>
        {description ? <span className="block text-[0.8125rem] text-muted">{description}</span> : null}
      </span>
    </label>
  );
}
