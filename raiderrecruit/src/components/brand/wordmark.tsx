import { branding } from "@/config/branding";
import { cn } from "@/lib/utils";

/**
 * TEMPORARY RaiderRecruit wordmark. This is not an official Sunnyvale High
 * School logo. Replace by setting `branding.logoSrc` once approved artwork
 * is available.
 */
export function BrandMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className={cn("shrink-0", className)}>
      <rect width="32" height="32" rx="6" fill="#2149d1" />
      <rect x="0.5" y="0.5" width="31" height="31" rx="5.5" fill="none" stroke="#ffffff" strokeOpacity="0.14" />
      <path d="M8 21.5 16 14l8 7.5" fill="none" stroke="#ffffff" strokeWidth="3.2" strokeLinecap="square" />
      <path d="M8 14.5 16 7l8 7.5" fill="none" stroke="#c7d5fb" strokeWidth="3.2" strokeLinecap="square" />
      <rect x="8" y="24" width="16" height="2.6" fill="#ffffff" fillOpacity="0.55" />
    </svg>
  );
}

export function Wordmark({
  tone = "auto", size = "md", tagline = false, className,
}: { tone?: "auto" | "onDark"; size?: "sm" | "md" | "lg"; tagline?: boolean; className?: string }) {
  if (branding.logoSrc) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={branding.logoSrc} alt={branding.appName} className={cn(size === "lg" ? "h-10" : "h-7", className)} />;
  }
  const text = size === "lg" ? "text-[2rem]" : size === "sm" ? "text-[1.125rem]" : "text-[1.375rem]";
  const mark = size === "lg" ? 40 : size === "sm" ? 24 : 28;
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)} aria-label={branding.appName}>
      <BrandMark size={mark} />
      <span className="flex flex-col">
        <span className={cn("font-display uppercase leading-none tracking-[0.02em]", text)}>
          <span className={tone === "onDark" ? "text-white" : "text-ink"}>Raider</span>
          <span className={tone === "onDark" ? "text-royal-300" : "text-primary-text"}>Recruit</span>
        </span>
        {tagline ? (
          <span className={cn("eyebrow mt-1 !text-[0.6875rem] !tracking-[0.12em]", tone === "onDark" ? "text-steel-300" : "text-muted")}>
            {branding.tagline}
          </span>
        ) : null}
      </span>
    </span>
  );
}
