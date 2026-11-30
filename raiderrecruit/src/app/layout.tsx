import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "@fontsource/barlow-condensed/600.css";
import "@fontsource/barlow-condensed/700.css";
import "./globals.css";
import { InstallPrompt } from "@/components/shell/install-prompt";
import { LiveBoot } from "@/components/shell/live-boot";
import { ToastProvider } from "@/components/ui/toast";
import { branding } from "@/config/branding";
import { BOOT_SCRIPT } from "@/lib/boot-script";

export const metadata: Metadata = {
  title: { default: `${branding.appName} · ${branding.schoolName}`, template: `%s · ${branding.appName}` },
  description: `${branding.appName} — free recruiting tools, guidance and accountability for ${branding.programName}. ${branding.tagline}`,
  applicationName: branding.appName,
  // Student-facing tool: keep it out of search engines.
  robots: { index: false, follow: false },
  // Home screen app on iPhone (icon comes from src/app/apple-icon.png).
  appleWebApp: { capable: true, title: branding.appName, statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#0a1a33" },
    { media: "(prefers-color-scheme: dark)", color: "#070c16" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
      </head>
      <body>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded-md focus:bg-surface focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:shadow-2">
          Skip to content
        </a>
        <ToastProvider>
          <LiveBoot />
          {children}
          <InstallPrompt />
        </ToastProvider>
      </body>
    </html>
  );
}
