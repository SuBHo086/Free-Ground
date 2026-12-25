import { useSyncExternalStore } from "react";
import { SHAPES, type ShapeStyle } from "../../../core/shapes";

// The editor's colours. The palette, with the person's own changes, and the last shape settings are remembered on this device only (a few colour codes, never
// anything from a file) until the person changes them, or removes everything in Settings.

/** 8 in a row: strong, light (good for highlights and fills), deep and neutral. */
export const DEFAULTS = [
  "#000000", "#c0392b", "#e67e22", "#f1c40f", "#1b7f3b", "#1f4fbf", "#6a1b9a", "#d81b60",
  "#ffffff", "#ff8a80", "#ffb347", "#ffeb3b", "#7cfc9a", "#7fd4ff", "#c5a3ff", "#ff9ecb",
  "#808080", "#7b241c", "#8d5524", "#f5f0e6", "#145a32", "#0b2a6b", "#00897b", "#e0e0e0",
];

const COLORS = "freeground.colors", SHAPE = "freeground.shape";
const isColor = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
const read = (key: string): unknown => { try { return JSON.parse(localStorage.getItem(key) ?? "null"); } catch { return null; } };
const write = (key: string, v: unknown) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage blocked: kept until the app closes */ } };

/** A saved palette; a slot that is missing or damaged gets its normal colour back. */
export const cleanPalette = (raw: unknown): string[] => DEFAULTS.map((d, i) => { const c: unknown = Array.isArray(raw) ? raw[i] : null; return isColor(c) ? c.toLowerCase() : d; });

let palette: string[] | null = null;
const watchers = new Set<() => void>();
const all = () => (palette ??= cleanPalette(read(COLORS)));
const save = (next: string[]) => { palette = next; write(COLORS, next); watchers.forEach((f) => f()); };

export const usePalette = () => useSyncExternalStore((f) => { watchers.add(f); return () => void watchers.delete(f); }, all);
/** Put a colour in a slot of the palette. One that is already there is not put in twice. */
export function setSlot(slot: number, color: string) {
  const c = color.toLowerCase();
  if (!all().includes(c)) save(all().map((x, i) => (i === slot ? c : x)));
}
export const resetPalette = () => save(DEFAULTS);

export const START_SHAPE: ShapeStyle = { shape: "rect", color: "#c0392b", line: 3, dash: false, fill: "", opacity: 1 };
/** The last shape settings used, each checked, so a damaged entry falls back to the normal one. */
export function cleanShape(raw: unknown): ShapeStyle {
  const s = (raw && typeof raw === "object" ? raw : {}) as Partial<ShapeStyle>, d = START_SHAPE;
  const num = (v: unknown, lo: number, hi: number, or: number) => (typeof v === "number" && v >= lo && v <= hi ? v : or);
  return {
    shape: SHAPES.includes(s.shape as never) ? s.shape! : d.shape, color: isColor(s.color) ? s.color : d.color, line: num(s.line, 1, 24, d.line),
    dash: s.dash === true, fill: isColor(s.fill) ? s.fill : "", opacity: num(s.opacity, 0.1, 1, d.opacity),
  };
}
export const lastShape = () => cleanShape(read(SHAPE));
export const keepShape = (s: ShapeStyle) => write(SHAPE, s);

/** Reads a typed colour: #abc, #aabbcc, #aabbccdd, rgb(1, 2, 3), rgba(1, 2, 3, 0.5) or just the numbers. Null when it is not one. */
export function parseColor(text: string): { hex: string; a?: number } | null {
  const t = text.trim().toLowerCase();
  const h = /^#?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(t)?.[1];
  if (h) {
    const full = h.length < 5 ? [...h].map((c) => c + c).join("") : h;
    return { hex: "#" + full.slice(0, 6), ...(full.length === 8 ? { a: Math.round((parseInt(full.slice(6), 16) / 255) * 100) / 100 } : {}) };
  }
  const n = /^(?:rgba?\s*\(([^()]*)\)|([^()]*))$/.exec(t);
  const parts = (n?.[1] ?? n?.[2] ?? "").trim().split(/\s*[,/]\s*|\s+/);
  if ((parts.length !== 3 && parts.length !== 4) || !parts.every((p) => /^(\d+\.?\d*|\.\d+)%?$/.test(p))) return null;
  const rgb = parts.slice(0, 3).map(Number);
  if (!rgb.every((v) => v <= 255)) return null; // a % here is not a number and stops too
  const a = parts[3] === undefined ? undefined : parts[3].endsWith("%") ? parseFloat(parts[3]) / 100 : Number(parts[3]);
  if (a !== undefined && a > 1) return null;
  return { hex: "#" + rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join(""), ...(a === undefined ? {} : { a }) };
}
/** "31, 79, 191" */
export const rgbOf = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ");
