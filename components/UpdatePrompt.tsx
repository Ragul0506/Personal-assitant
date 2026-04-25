"use client";

import { useEffect } from "react";
import { toast } from "sonner";

// BeforeInstallPromptEvent is not in the TypeScript DOM lib yet.
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export function UpdatePrompt() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

    // ── Service-worker update detection ──────────────────────────────────────
    //
    // With skipWaiting: true in the Workbox config the new SW activates
    // immediately without waiting. This fires a "controllerchange" event on
    // every open tab.  We compare against the controller that was active when
    // this component mounted:
    //   • null  → first-ever install → no toast (page already uses this SW)
    //   • non-null → update → show "reload to get new version" toast
    //
    let previousController: ServiceWorker | null = navigator.serviceWorker.controller;

    const handleControllerChange = () => {
      if (previousController) {
        toast.info("New version available!", {
          id: "sw-update",
          description: "DevVault has been updated in the background.",
          action: {
            label: "Reload now",
            onClick: () => window.location.reload(),
          },
          // Keep the toast on screen until the user decides.
          duration: Infinity,
          dismissible: true,
        });
      }
      // Track for any subsequent update cycles.
      previousController = navigator.serviceWorker.controller;
    };

    navigator.serviceWorker.addEventListener("controllerchange", handleControllerChange);

    // ── Install-to-home-screen prompt ────────────────────────────────────────
    //
    // The browser fires this before showing its own mini-info bar. We capture
    // it, prevent the default, and surface a friendlier install toast instead.
    //
    let deferredInstall: BeforeInstallPromptEvent | null = null;

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      deferredInstall = e as BeforeInstallPromptEvent;

      toast("Install DevVault", {
        id: "pwa-install",
        description: "Add to your home screen for a native app experience.",
        action: {
          label: "Install",
          onClick: async () => {
            if (!deferredInstall) return;
            try {
              await deferredInstall.prompt();
              const { outcome } = await deferredInstall.userChoice;
              if (outcome === "accepted") {
                deferredInstall = null;
                toast.dismiss("pwa-install");
              }
            } catch {
              // User may have already dismissed the native prompt.
            }
          },
        },
        duration: 10_000,
      });
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);

    // ── Cleanup ──────────────────────────────────────────────────────────────
    return () => {
      navigator.serviceWorker.removeEventListener("controllerchange", handleControllerChange);
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    };
  }, []);

  // Renders nothing — all UI is via sonner toasts.
  return null;
}
