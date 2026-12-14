// What the round quick menu offers (Windows app). First a wheel of plain-word categories; a category turns the same
// wheel into its choices. Only choices whose tool accepts every selected file are shown; empty categories disappear.
import { getTool } from "../core/registry";
import { extOf } from "./looks";
import { VIEW_EXTS } from "./viewer/kinds";

/** What happens when a choice is picked. tool "read" opens the reader/viewer. */
export interface Choice {
  tool: string;
  opts?: Record<string, string>;
  /** Start right away (the user lands on "Ready to save"). Choices that need typing open the tool screen instead. */
  auto?: boolean;
  /** Open the PDF reader with the editor on. */
  edit?: boolean;
}
export interface MenuItem { label: string; icon: string; hint: string; choice?: Choice; children?: MenuItem[] }

const leaf = (label: string, icon: string, hint: string, choice: Choice): MenuItem => ({ label, icon, hint, choice });

const PDF: MenuItem[] = [
  leaf("Read", "read", "Open it in the reader.", { tool: "read" }),
  leaf("Edit", "pencil", "Add text, highlight or cover things.", { tool: "read", edit: true }),
  leaf("Combine", "merge", "Join these PDFs into one, in the order you choose.", { tool: "merge-pdf" }),
  { label: "Compress", icon: "compress", hint: "Make the file smaller.", children: [
    leaf("No quality loss", "compress", "Removes waste only. Pages look exactly the same.", { tool: "compress-pdf", opts: { squeeze: "0" }, auto: true }),
    leaf("Balanced", "compress", "Pictures inside get smaller. Text stays sharp and searchable.", { tool: "compress-pdf", opts: { squeeze: "35" }, auto: true }),
    leaf("Smallest file", "compress", "Every page becomes a picture. Text can no longer be selected.", { tool: "compress-pdf", opts: { squeeze: "100" }, auto: true }),
    leaf("Choose the size…", "resize", "Use the slider and see the size before saving.", { tool: "compress-pdf" }),
  ] },
  { label: "Pages", icon: "grid", hint: "Split, remove, turn or reorder pages.", children: [
    leaf("Split", "split", "Cut it into several files.", { tool: "split-pdf" }),
    leaf("Keep some pages", "extract", "Make a new PDF from the pages you pick.", { tool: "extract-pages" }),
    leaf("Delete pages", "remove", "Remove the pages you pick.", { tool: "delete-pages" }),
    leaf("Rotate", "rotate", "Turn all pages, or only some.", { tool: "rotate-pdf" }),
    leaf("Reverse order", "reverse", "Last page first.", { tool: "reverse-pdf", auto: true }),
    leaf("Add blank pages", "addpage", "Insert empty pages.", { tool: "add-blank-pages" }),
  ] },
  { label: "Convert", icon: "convert", hint: "Turn it into pictures or text.", children: [
    leaf("To pictures", "images", "One picture per page.", { tool: "pdf-to-images", auto: true }),
    leaf("To text", "text", "All the words, as a text file.", { tool: "pdf-to-text", auto: true }),
  ] },
  { label: "More", icon: "more", hint: "Page numbers, watermark and more.", children: [
    leaf("Page numbers", "hash", "Number every page.", { tool: "page-numbers" }),
    leaf("Watermark", "drop", "Write text across the pages.", { tool: "watermark-pdf" }),
    leaf("Pages per sheet", "grid", "Put 2 or 4 pages on one sheet.", { tool: "pages-per-sheet" }),
    leaf("Page size", "resize", "Fit pages to A4 or Letter.", { tool: "page-size" }),
    leaf("Remove hidden details", "eraser", "Remove author, app and dates stored inside.", { tool: "strip-metadata", auto: true }),
  ] },
];

const PICTURE: MenuItem[] = [
  leaf("View", "image", "Open the picture.", { tool: "read" }),
  { label: "Compress", icon: "shrink", hint: "Make the picture smaller.", children: [
    leaf("Light", "shrink", "Barely visible change.", { tool: "compress-image", opts: { squeeze: "10" }, auto: true }),
    leaf("Balanced", "shrink", "Much smaller, still sharp.", { tool: "compress-image", opts: { squeeze: "35" }, auto: true }),
    leaf("Smallest file", "shrink", "Lower quality and fewer pixels.", { tool: "compress-image", opts: { squeeze: "85" }, auto: true }),
    leaf("Choose the size…", "resize", "Use the slider and see the size before saving.", { tool: "compress-image" }),
  ] },
  { label: "Convert", icon: "convert", hint: "Change the picture type.", children: [
    leaf("To JPG", "convert", "Works everywhere.", { tool: "convert-image", opts: { to: "jpg" }, auto: true }),
    leaf("To PNG", "convert", "Sharp edges, keeps see-through parts.", { tool: "convert-image", opts: { to: "png" }, auto: true }),
    leaf("To WebP", "convert", "Small, for websites.", { tool: "convert-image", opts: { to: "webp" }, auto: true }),
    leaf("To PDF", "file", "Put the pictures into one PDF.", { tool: "images-to-pdf", auto: true }),
  ] },
  leaf("Resize & crop", "crop", "Resize, crop to a shape, rotate or flip.", { tool: "edit-image" }),
  leaf("Remove photo data", "hidden", "Remove camera, place and date details.", { tool: "remove-exif", auto: true }),
];

/** Can this choice take these files? */
function fits(c: Choice, names: string[]) {
  if (c.tool === "read") return names.length === 1 && VIEW_EXTS.includes(extOf(names[0]!)) && (!c.edit || extOf(names[0]!) === ".pdf");
  const t = getTool(c.tool);
  if (!t || t.hidden) return false;
  if (names.length < t.minFiles || (!t.multiple && names.length > 1)) return false;
  return names.every((n) => t.accept.includes(extOf(n)));
}

function prune(items: MenuItem[], names: string[]): MenuItem[] {
  return items.flatMap((it) => {
    if (it.choice) return fits(it.choice, names) ? [it] : [];
    const kids = prune(it.children ?? [], names);
    return kids.length ? [{ ...it, children: kids }] : [];
  });
}

const PICTURE_EXTS = [".jpg", ".jpeg", ".png", ".webp", ".svg"];
export function menuFor(names: string[]): MenuItem[] {
  if (!names.length) return [];
  if (names.every((n) => extOf(n) === ".pdf")) return prune(PDF, names);
  if (names.every((n) => PICTURE_EXTS.includes(extOf(n)))) return prune(PICTURE, names);
  return prune([leaf("Read", "read", "Open it here.", { tool: "read" })], names);
}
