"use client";
// beforeinstallprompt is Chromium-only; iOS gets a written guide instead.
type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let deferred: BIP | null = null;
const subs = new Set<() => void>();

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as BIP;
    subs.forEach((f) => f());
  });
}

export const canPrompt = () => !!deferred;
export const onInstallable = (f: () => void) => (subs.add(f), () => void subs.delete(f));
export async function promptInstall() {
  if (!deferred) return false;
  await deferred.prompt();
  const { outcome } = await deferred.userChoice;
  deferred = null;
  return outcome === "accepted";
}
export const isStandalone = () =>
  typeof window !== "undefined" &&
  (matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
export const isIOS = () => typeof navigator !== "undefined" && /iphone|ipad|ipod/i.test(navigator.userAgent);

/** Quiet install line: at most once every 5 sessions, starting with the 3rd. */
export function shouldShowInstallNote(): boolean {
  if (isStandalone()) return false;
  const s = Number(localStorage.getItem("heed-sessions") || 0);
  const last = Number(localStorage.getItem("heed-install-shown") ?? -99);
  if (s < 3 || s - last < 5) return false;
  localStorage.setItem("heed-install-shown", String(s));
  return true;
}
export function countSession() {
  if (sessionStorage.getItem("heed-counted")) return;
  sessionStorage.setItem("heed-counted", "1");
  localStorage.setItem("heed-sessions", String(Number(localStorage.getItem("heed-sessions") || 0) + 1));
}
