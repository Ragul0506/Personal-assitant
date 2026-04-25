import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

import "./globals.css";

import { Clock } from "@/components/clock";
import { CommandPalette } from "@/components/command-palette";
import { PomodoroTimer } from "@/components/pomodoro-timer";
import { Sidebar } from "@/components/sidebar";
import { Providers } from "@/app/providers";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { Toaster } from "@/components/ui/sonner";
import { ChatWidget } from "@/components/chat/ChatWidget";
import { UpdatePrompt } from "@/components/UpdatePrompt";
import { OfflineBanner } from "@/components/OfflineBanner";

// ── PWA viewport config ────────────────────────────────────────────────────────
// Exported as `viewport` so Next.js injects the correct <meta> tags and avoids
// the "themeColor inside metadata" deprecation warning.
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8fafc" },
    { media: "(prefers-color-scheme: dark)", color: "#0f172a" },
  ],
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

// ── App metadata ───────────────────────────────────────────────────────────────
export const metadata: Metadata = {
  title: {
    default: "DevVault",
    template: "%s · DevVault",
  },
  description: "A private knowledge and productivity workspace — notes, tasks, and AI chat.",
  // Tells Next.js to emit <link rel="manifest" href="/manifest.json">
  manifest: "/manifest.json",
  // Apple-specific PWA meta tags
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "DevVault",
  },
  // Open Graph / social sharing
  openGraph: {
    type: "website",
    title: "DevVault",
    description: "A private knowledge and productivity workspace.",
    siteName: "DevVault",
  },
  // Prevent search engines from indexing the personal workspace
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Apple touch icon — referenced directly since Next.js metadata API
            doesn't currently expose a "apple-touch-icon" shortcut */}
        <link rel="apple-touch-icon" href="/icons/icon.svg" />
      </head>
      <body>
        <Providers>
          <div className="min-h-screen bg-background">
            <Sidebar />
            <div className="min-h-screen lg:pl-72">
              <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur">
                <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6">
                  <div className="flex items-center gap-3">
                    <div className="lg:hidden">
                      <div className="text-sm font-semibold">DevVault</div>
                      <div className="text-[11px] text-muted-foreground">Workspace</div>
                    </div>
                    <CommandPalette />
                  </div>
                  <div className="flex items-center gap-3">
                    <Clock />
                    <PomodoroTimer />
                    <ThemeSwitcher />
                  </div>
                </div>
              </header>

              {/* Offline banner sits directly below the sticky header */}
              <OfflineBanner />

              <main className="px-4 py-6 sm:px-6">{children}</main>
            </div>
          </div>

          {/* Global floating widgets */}
          <ChatWidget />

          {/* SW update + install-prompt toasts — renders nothing itself */}
          <UpdatePrompt />

          <Toaster richColors closeButton />
        </Providers>
      </body>
    </html>
  );
}
