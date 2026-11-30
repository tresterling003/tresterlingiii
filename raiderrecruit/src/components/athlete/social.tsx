"use client";

import { Check, Copy, ExternalLink, Film, ShieldCheck } from "lucide-react";
import { useMemo, useState } from "react";
import { copyText } from "@/components/email/shared";
import { useToast } from "@/components/ui/toast";
import { useAthleteConsole } from "@/components/shell/console";
import { SOCIAL_TIPS, socialPosts, type SocialPost } from "@/lib/social";
import { cn } from "@/lib/utils";
import { Card, PillLink, ScreenTitle, SectionTitle } from "./ui";

function usePosts(includeGpa = false): SocialPost[] {
  const { state, athlete } = useAthleteConsole();
  return useMemo(() => socialPosts({ athlete, contacts: state.contacts, camps: state.camps, campRsvps: state.campRsvps, includeGpa }), [athlete, state.contacts, state.camps, state.campRsvps, includeGpa]);
}

/** A ready-made post: read it, copy it, or open X with it filled in. */
export function CaptionCard({ post, compact = false }: { post: SocialPost; compact?: boolean }) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    const ok = await copyText(post.text);
    setCopied(ok);
    toast(ok ? "Copied. Paste it into your post." : "Couldn't copy. Press and hold the text to copy it.", ok ? "success" : "error");
    if (ok) window.setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className={cn("rounded-2xl", compact ? "bg-surface p-3" : "bg-surface-2 p-4")} data-testid={`caption-${post.id}`}>
      {!compact ? (
        <>
          <p className="font-semibold text-ink">{post.title}</p>
          <p className="mb-3 text-sm text-muted">{post.where}</p>
        </>
      ) : null}
      <p className="whitespace-pre-wrap rounded-xl bg-bg/60 p-3 text-[0.9375rem] leading-relaxed text-ink select-text" data-testid="caption-text">{post.text}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={copy} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-semibold text-primary-fg hover:bg-primary-hover" data-testid="copy-caption">
          {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}{copied ? "Copied" : "Copy caption"}
        </button>
        {post.xIntent ? (
          <a href={post.xIntent} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-1.5 rounded-full bg-surface-3 px-4 text-sm font-semibold text-ink hover:bg-line">
            Post on X<ExternalLink className="size-4" aria-hidden />
          </a>
        ) : null}
      </div>
    </div>
  );
}

/** The highlight caption, for the "Post your highlights" checklist item. */
export function HighlightCaption() {
  const { athlete } = useAthleteConsole();
  const post = usePosts().find((p) => p.id === "highlight")!;
  const film = athlete.recruiting.highlightUrl || athlete.recruiting.hudlUrl;
  return (
    <div className="mt-3 space-y-2">
      {!film ? <p className="text-sm font-semibold text-warning">Add your film link first so it's in the post.</p> : null}
      <CaptionCard post={post} compact />
    </div>
  );
}

export function SocialView() {
  const { athlete } = useAthleteConsole();
  const [gpa, setGpa] = useState(false);
  const posts = usePosts(gpa);
  const film = athlete.recruiting.highlightUrl || athlete.recruiting.hudlUrl;
  return (
    <div className="animate-fade-up space-y-8">
      <ScreenTitle sub="Coaches look you up" title="Social Media" />
      {!film ? (
        <Card className="flex flex-wrap items-center gap-3">
          <Film className="size-6 text-warning" aria-hidden />
          <p className="min-w-0 flex-1 text-ink">Add your film link and it goes right into your posts.</p>
          <PillLink href="/athlete/profile?edit=recruiting" size="md">Add film</PillLink>
        </Card>
      ) : null}
      <section>
        <SectionTitle>Ready to post</SectionTitle>
        <p className="-mt-1 mb-3 text-muted">Written for you from your profile. Copy one and post it from your own account.</p>
        <div className="space-y-3">
          {posts.map((p) => (
            <div key={p.id}>
              <CaptionCard post={p} />
              {p.id === "bio" ? (
                <label className="mt-2 flex items-center gap-2 px-1 text-sm text-muted">
                  <input type="checkbox" className="size-4" checked={gpa} onChange={(e) => setGpa(e.target.checked)} />
                  Put my GPA in my bio (your GPA is private unless you add it)
                </label>
              ) : null}
            </div>
          ))}
        </div>
      </section>
      <section>
        <SectionTitle>Tips</SectionTitle>
        <Card>
          <ul className="space-y-2.5">
            {SOCIAL_TIPS.map((t) => <li key={t} className="flex gap-2.5 text-ink"><ShieldCheck className="mt-0.5 size-5 shrink-0 text-primary-text" aria-hidden /><span>{t}</span></li>)}
          </ul>
        </Card>
      </section>
    </div>
  );
}
