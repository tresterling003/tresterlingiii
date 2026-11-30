import { branding } from "@/config/branding";
import { cn } from "@/lib/utils";
import raiderMark from "@/assets/raider-mark.png";

/** The Raiders logo on a white tile (the same art as the app icon), supplied by the program. */
const MARK_SRC: string = typeof raiderMark === "string" ? raiderMark : (raiderMark as { src: string }).src;

export function BrandMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={MARK_SRC} width={size} height={size} alt="" aria-hidden className={cn("shrink-0 rounded-[22%] bg-white object-contain", className)} />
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
