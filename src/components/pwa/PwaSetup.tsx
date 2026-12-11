"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

function subscribe() {
  return () => {};
}

function needsIosInstructions(): boolean {
  const isIos =
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isStandalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return isIos && !isStandalone;
}

export function PwaSetup() {
  const pathname = usePathname();
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(
    null,
  );
  const [showHelp, setShowHelp] = useState(false);
  const isIos = useSyncExternalStore(
    subscribe,
    needsIosInstructions,
    () => false,
  );

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch((error) => {
        console.error("[pwa] تعذّر تسجيل عامل الخدمة", error);
      });
    }

    function handlePrompt(event: Event) {
      event.preventDefault();
      setPromptEvent(event as InstallPromptEvent);
    }

    function handleInstalled() {
      setPromptEvent(null);
    }

    window.addEventListener("beforeinstallprompt", handlePrompt);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handlePrompt);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  if (pathname !== "/" || (!promptEvent && !isIos)) return null;

  async function handleInstall() {
    if (!promptEvent) {
      setShowHelp((value) => !value);
      return;
    }
    await promptEvent.prompt();
    await promptEvent.userChoice;
    setPromptEvent(null);
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pt-4 text-center">
      <button
        type="button"
        onClick={handleInstall}
        className="rounded-xl border border-line bg-surface-raised px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-surface"
      >
        ثبّت التطبيق
      </button>
      {showHelp && !promptEvent ? (
        <p role="status" className="mt-2 text-sm text-muted">
          افتح قائمة المشاركة في المتصفح، ثم اختر «إضافة إلى الشاشة الرئيسية».
        </p>
      ) : null}
    </div>
  );
}