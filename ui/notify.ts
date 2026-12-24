import { Capacitor, registerPlugin } from "@capacitor/core";
import { desktop } from "./desktop";

// "Your files are ready" from the phone or Windows itself, when a job ends while the person is in another app.
// Made on this device, never over the internet. Off until switched on in Settings. File names are never shown.

export interface Notice { title: string; text: string }
interface JobNotice {
  allowed(): Promise<{ allowed: boolean }>;
  ask(): Promise<{ allowed: boolean }>;
  show(n: Notice): Promise<void>;
}
const phone = Capacitor.isNativePlatform() ? registerPlugin<JobNotice>("JobNotice") : undefined;
export const canNotify = !!phone || !!desktop;

const KEY = "freeground.notify";
export const notifyOn = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } };
export function setNotify(on: boolean) {
  try { if (on) localStorage.setItem(KEY, "1"); else localStorage.removeItem(KEY); } catch { /* not remembered */ }
}

/** Does the phone or Windows let us? `ask` shows Android's own question. Windows has no question: its Settings decide. */
export const notifyAllowed = async (ask: boolean) =>
  phone ? (await (ask ? phone.ask() : phone.allowed())).allowed : !!desktop && desktop.core.invoke<boolean>("notify_allowed");

export function notifyIfAway(n: Notice) {
  const away = phone ? document.hidden : !document.hasFocus();
  if (!canNotify || !away || !notifyOn()) return;
  void (phone ? phone.show(n) : desktop!.core.invoke("notify", { ...n })).catch(() => { /* the message inside the app is still there */ });
}
