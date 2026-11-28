import { Wordmark } from "@/components/brand/wordmark";
import { ButtonLink } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main id="main" className="grid min-h-dvh place-items-center bg-bg px-4">
      <div className="max-w-md text-center">
        <Wordmark />
        <h1 className="mt-8 font-display text-3xl uppercase text-ink">Page not found</h1>
        <p className="mt-2 text-sm text-muted">That page doesn&apos;t exist. It may have moved, or the link may be incorrect.</p>
        <ButtonLink href="/" className="mt-6">Back to RaiderRecruit</ButtonLink>
      </div>
    </main>
  );
}
