"use client";

import { Mail } from "lucide-react";
import type { ReactNode } from "react";
import { mailtoUrl, openInGmail, type Compose } from "@/lib/email/gmail";
import { cn } from "@/lib/utils";

/** Opens the ready email as a Gmail draft (the app on phones, gmail.com on computers). */
export function GmailButton({ compose, onOpen, className, children, testId = "open-gmail" }: { compose: Compose; onOpen?: () => void; className?: string; children?: ReactNode; testId?: string }) {
  return (
    <button
      type="button"
      data-testid={testId}
      data-gmail-to={compose.to ?? ""}
      onClick={() => { openInGmail(compose); onOpen?.(); }}
      className={cn("inline-flex items-center justify-center gap-2 font-semibold [&_svg]:size-[18px]", className)}
    >
      {children ?? <><Mail aria-hidden />Open in Gmail</>}
    </button>
  );
}

/** For anyone who doesn't use Gmail: opens their default email app. */
export function OtherEmailAppLink({ compose, className, testId = "open-mail" }: { compose: Compose; className?: string; testId?: string }) {
  return (
    <a href={mailtoUrl(compose)} data-testid={testId} className={cn("text-sm font-semibold text-muted underline-offset-2 hover:text-ink hover:underline", className)}>
      Use another email app
    </a>
  );
}
