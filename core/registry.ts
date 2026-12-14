import type { OptionField, Platform, ToolMeta } from "./types";

// ONE list drives home, search, tags and routing. Adding a tool = one entry here + one file core/tools/<id>.ts.
const ALL: Platform[] = ["web", "extension", "desktop", "mobile"];
const pdf1 = { platforms: ALL, accept: [".pdf"], minFiles: 1, multiple: false };
const pagesField = (label: string, hint: string, def = ""): OptionField => ({
  id: "pages", label, type: "text", default: def, placeholder: "1-3, 5, 8-", hint,
});

// New tools start as "beta" and become "stable" only after the done criteria (FREE_GROUND.md section 12).
const registered: ToolMeta[] = [
  {
    id: "merge-pdf",
    name: "Merge PDF",
    description: "Combine several PDFs into one, in the order you choose.",
    status: "beta",
    keywords: ["merge", "combine", "join", "pdf", "concatenate", "append"],
    platforms: ALL,
    accept: [".pdf"],
    minFiles: 2,
    multiple: true,
  },
  {
    id: "compress-pdf",
    name: "Compress PDF",
    description: "Make a PDF smaller. Light loses nothing; Smart shrinks the pictures inside; Strong gives the smallest file.",
    status: "beta",
    keywords: ["compress", "compression", "reduce", "shrink", "smaller", "size", "optimize", "optimise", "pdf", "kb", "mb"],
    ...pdf1,
    options: [
      {
        id: "level", label: "Level", type: "select", default: "light",
        choices: [
          { value: "light", label: "Light: no quality loss" },
          { value: "smart", label: "Smart: smaller pictures, text kept" },
          { value: "strong", label: "Strong: smallest, pages become pictures" },
        ],
        hint: "Light removes hidden junk and packs the file tighter. Smart also shrinks photos and scans inside (JPEG pictures for now); text stays. Strong turns every page into a picture: the biggest shrink and it works on any PDF, but text can no longer be selected or searched.",
      },
      {
        id: "target", label: "Make it smaller than (KB, optional)", type: "text", default: "", placeholder: "e.g. 200",
        showIf: { id: "level", values: ["strong"] },
        hint: "For upload forms with a size limit. Leave empty to use the quality below. If it cannot get that small, you get the smallest version and a note.",
      },
      {
        id: "quality", label: "Picture quality", type: "select", default: "balanced", showIf: { id: "level", values: ["smart", "strong"] },
        choices: [
          { value: "good", label: "Good: barely visible change" },
          { value: "balanced", label: "Balanced: sharp on screen, fine to print" },
          { value: "small", label: "Smallest: for upload size limits" },
        ],
      },
      {
        id: "hidden", label: "Hidden editing data", type: "select", default: "remove", showIf: { id: "level", values: ["light", "smart"] },
        choices: [{ value: "remove", label: "Remove it (smaller)" }, { value: "keep", label: "Keep it" }],
        hint: "Apps like Photoshop and Illustrator store their own editing data inside PDFs. Removing it does not change how pages look, but that app may no longer reopen the file with layers.",
      },
    ],
  },
  {
    id: "split-pdf",
    name: "Split PDF",
    description: "Cut one PDF into several files, by page ranges or every N pages.",
    status: "beta",
    keywords: ["split", "divide", "separate", "cut", "pdf", "pages", "ranges"],
    ...pdf1,
    options: [{
      id: "split", label: "Where to split", type: "text", default: "", placeholder: "3   or   1-3, 4-6, 7-",
      hint: "One number (like 3) = a new file after every 3 pages. Ranges (like 1-3, 4-6) = one file per range.",
    }],
  },
  {
    id: "extract-pages",
    name: "Extract pages",
    description: "Keep only the pages you pick, in the order you type them.",
    status: "beta",
    keywords: ["extract", "pick", "select", "keep", "pages", "pdf", "reorder"],
    ...pdf1,
    options: [pagesField("Pages to keep", "Pages count from 1. Example: 1-3, 5, 8- (8- means page 8 to the end).")],
  },
  {
    id: "delete-pages",
    name: "Delete pages",
    description: "Remove the pages you pick and keep the rest.",
    status: "beta",
    keywords: ["delete", "remove", "drop", "pages", "pdf"],
    ...pdf1,
    options: [pagesField("Pages to delete", "Pages count from 1. Example: 2, 4-6")],
  },
  {
    id: "rotate-pdf",
    name: "Rotate PDF",
    description: "Turn all pages, or only the ones you pick, clockwise.",
    status: "beta",
    keywords: ["rotate", "turn", "flip", "sideways", "upside", "pdf", "pages"],
    ...pdf1,
    options: [
      {
        id: "angle", label: "Turn clockwise by", type: "select", default: "90",
        choices: [{ value: "90", label: "90 degrees" }, { value: "180", label: "180 degrees (upside down)" }, { value: "270", label: "270 degrees (90 the other way)" }],
      },
      pagesField("Pages (leave empty for all)", "Example: 2, 4-6"),
    ],
  },
  {
    id: "reverse-pdf",
    name: "Reverse pages",
    description: "Flip the page order, last page first.",
    status: "beta",
    keywords: ["reverse", "backwards", "flip", "order", "pages", "pdf"],
    ...pdf1,
  },
  {
    id: "convert-image",
    name: "Convert images",
    description: "Change pictures between JPG, PNG and WebP. SVG drawings can be turned into JPG, PNG or WebP too.",
    status: "beta",
    keywords: ["convert", "image", "images", "picture", "photo", "jpg", "jpeg", "png", "webp", "svg", "format", "change"],
    platforms: ALL,
    accept: [".jpg", ".jpeg", ".png", ".webp", ".svg"],
    minFiles: 1,
    multiple: true,
    options: [
      {
        id: "to", label: "Convert to", type: "select", default: "png",
        choices: [
          { value: "png", label: "PNG: sharp, keeps see-through parts" },
          { value: "jpg", label: "JPG: smallest for photos, works everywhere" },
          { value: "webp", label: "WebP: small, for websites" },
        ],
        hint: "The new file contains only the picture: camera details (date, place) are not copied. See-through parts become white in JPG.",
      },
      {
        id: "quality", label: "Quality", type: "select", default: "high", showIf: { id: "to", values: ["jpg", "webp"] },
        choices: [
          { value: "high", label: "High" },
          { value: "normal", label: "Normal (smaller)" },
          { value: "small", label: "Small (smallest)" },
        ],
      },
      {
        id: "svgsize", label: "Size for SVG drawings", type: "select", default: "1000",
        choices: [
          { value: "512", label: "Small: 512 px" },
          { value: "1000", label: "Medium: 1000 px" },
          { value: "2000", label: "Large: 2000 px" },
          { value: "4000", label: "Extra large: 4000 px" },
        ],
        hint: "Only used for SVG files: the longest side of the picture made from the drawing. Photos keep their own size.",
      },
    ],
  },
  {
    id: "remove-exif",
    name: "Remove photo data",
    description: "Remove hidden details from pictures: camera, phone, date, GPS place, comments. The picture is not changed.",
    status: "beta",
    keywords: ["exif", "metadata", "gps", "location", "privacy", "remove", "strip", "clean", "photo", "jpg", "png", "webp", "camera"],
    platforms: ALL,
    accept: [".jpg", ".jpeg", ".png", ".webp"],
    minFiles: 1,
    multiple: true,
  },
  {
    id: "compress-image",
    name: "Compress images",
    description: "Make pictures smaller to send or upload. Optionally aim for a size limit, like under 200 KB.",
    status: "beta",
    keywords: ["compress", "reduce", "shrink", "smaller", "size", "kb", "mb", "image", "photo", "jpg", "webp", "optimize", "upload"],
    platforms: ALL,
    accept: [".jpg", ".jpeg", ".png", ".webp"],
    minFiles: 1,
    multiple: true,
    options: [
      {
        id: "target", label: "Make each picture smaller than (KB, optional)", type: "text", default: "", placeholder: "e.g. 200",
        hint: "For upload forms with a size limit. Leave empty to use the quality below. If it cannot get that small, you get the smallest version and a note.",
      },
      {
        id: "quality", label: "Picture quality", type: "select", default: "balanced", showIf: { id: "target", values: [""] },
        choices: [
          { value: "good", label: "Good: barely visible change" },
          { value: "balanced", label: "Balanced: much smaller, still sharp" },
          { value: "small", label: "Smallest: for tiny files" },
        ],
      },
      {
        id: "longest", label: "Longest side", type: "select", default: "",
        choices: [
          { value: "", label: "Keep the original size" },
          { value: "3000", label: "3000 px" },
          { value: "2000", label: "2000 px" },
          { value: "1600", label: "1600 px" },
          { value: "1200", label: "1200 px" },
          { value: "800", label: "800 px" },
        ],
        hint: "Smaller pixels make a much smaller file. Pictures are never enlarged.",
      },
      {
        id: "to", label: "Save as", type: "select", default: "jpg",
        choices: [{ value: "jpg", label: "JPG: works everywhere" }, { value: "webp", label: "WebP: smaller, for websites" }],
        hint: "See-through parts become white in JPG. Camera and location details are not copied.",
      },
    ],
  },
  {
    id: "edit-image",
    name: "Resize, crop & rotate",
    description: "Resize pictures, crop to a shape or an ID photo size, rotate and flip. Many at once.",
    status: "beta",
    keywords: ["resize", "crop", "rotate", "flip", "mirror", "scale", "passport", "id", "photo", "square", "size", "image", "turn"],
    platforms: ALL,
    accept: [".jpg", ".jpeg", ".png", ".webp"],
    minFiles: 1,
    multiple: true,
    options: [
      {
        id: "crop", label: "Crop to a shape", type: "select", default: "",
        choices: [
          { value: "", label: "No crop" },
          { value: "id35x45", label: "ID photo 35 x 45 mm (413 x 531 px)" },
          { value: "id2x2", label: "ID photo 2 x 2 inch (600 x 600 px)" },
          { value: "1:1", label: "Square 1:1" },
          { value: "4:3", label: "4:3 wide" },
          { value: "3:2", label: "3:2 wide" },
          { value: "16:9", label: "16:9 widescreen" },
          { value: "3:4", label: "3:4 tall" },
          { value: "2:3", label: "2:3 tall" },
          { value: "9:16", label: "9:16 story" },
        ],
        hint: "The crop keeps the centre of the picture. For ID photos, put the face in the middle first.",
      },
      {
        id: "size", label: "Resize", type: "select", default: "", showIf: { id: "crop", values: ["", "1:1", "4:3", "3:2", "16:9", "3:4", "2:3", "9:16"] },
        choices: [
          { value: "", label: "Keep the size" },
          { value: "p75", label: "75%" },
          { value: "p50", label: "50%" },
          { value: "p25", label: "25%" },
          { value: "2000", label: "Longest side 2000 px" },
          { value: "1600", label: "Longest side 1600 px" },
          { value: "1200", label: "Longest side 1200 px" },
          { value: "800", label: "Longest side 800 px" },
          { value: "512", label: "Longest side 512 px" },
        ],
        hint: "Pictures are never enlarged.",
      },
      {
        id: "rotate", label: "Rotate", type: "select", default: "0",
        choices: [{ value: "0", label: "No rotation" }, { value: "90", label: "Right 90°" }, { value: "180", label: "Upside down 180°" }, { value: "270", label: "Left 90°" }],
      },
      {
        id: "flip", label: "Flip", type: "select", default: "",
        choices: [{ value: "", label: "No flip" }, { value: "h", label: "Mirror (left to right)" }, { value: "v", label: "Upside down (top to bottom)" }],
      },
      {
        id: "to", label: "Save as", type: "select", default: "same",
        choices: [{ value: "same", label: "Same type as the original" }, { value: "jpg", label: "JPG" }, { value: "png", label: "PNG" }, { value: "webp", label: "WebP" }],
        hint: "Camera and location details are not copied to the new picture.",
      },
    ],
  },
  {
    id: "pdf-to-images",
    name: "PDF to pictures",
    description: "Save every page (or the pages you pick) of a PDF as a picture, PNG or JPG.",
    status: "beta",
    keywords: ["pdf", "image", "images", "picture", "png", "jpg", "jpeg", "convert", "export", "page", "screenshot", "photo"],
    ...pdf1,
    options: [
      { id: "to", label: "Picture type", type: "select", default: "png", choices: [{ value: "png", label: "PNG: sharp text, bigger files" }, { value: "jpg", label: "JPG: smaller files" }] },
      {
        id: "dpi", label: "Detail", type: "select", default: "150",
        choices: [
          { value: "72", label: "Screen: 72 dpi (smallest)" },
          { value: "100", label: "Light: 100 dpi" },
          { value: "150", label: "Good: 150 dpi" },
          { value: "200", label: "Sharp: 200 dpi" },
          { value: "300", label: "Print: 300 dpi (largest)" },
        ],
        hint: "More detail means bigger pictures and more memory. Very large pages are drawn a little smaller so they fit.",
      },
      pagesField("Pages (empty = all)", "Pages count from 1. Example: 1-3, 5, 8- (8- means page 8 to the end). Leave empty for every page."),
      {
        id: "pack", label: "Save as", type: "select", default: "zip",
        choices: [{ value: "zip", label: "One ZIP file (recommended)" }, { value: "separate", label: "Separate pictures" }],
        hint: "Browsers often block 50 downloads at once, so a ZIP is safer for many pages.",
      },
    ],
  },
  {
    id: "pdf-to-text",
    name: "PDF to text",
    description: "Copy the text out of a PDF into a plain text file. Works for PDFs made on a computer, not for scans.",
    status: "beta",
    keywords: ["pdf", "text", "txt", "extract", "copy", "convert", "words", "content"],
    ...pdf1,
    options: [
      pagesField("Pages (empty = all)", "Example: 1-3, 5, 8-. Leave empty for the whole PDF."),
      {
        id: "marks", label: "Page breaks", type: "select", default: "pages",
        choices: [{ value: "pages", label: "Mark each page (--- Page 3 ---)" }, { value: "plain", label: "Plain text only" }],
        hint: "Text in columns or tables may come out in a different order than it looks, depending on how the PDF was made.",
      },
    ],
  },
  {
    id: "images-to-pdf",
    name: "Images to PDF",
    description: "Put JPG and PNG pictures into one PDF, one picture per page, in the order you choose.",
    status: "beta",
    keywords: ["image", "images", "picture", "photo", "jpg", "jpeg", "png", "convert", "pdf"],
    platforms: ALL,
    accept: [".jpg", ".jpeg", ".png"],
    minFiles: 1,
    multiple: true,
    options: [{
      id: "size", label: "Page size", type: "select", default: "fit",
      choices: [{ value: "fit", label: "Same size as each picture" }, { value: "a4", label: "A4 with a small margin" }],
    }],
  },
  {
    id: "page-numbers",
    name: "Add page numbers",
    description: "Number every page, at the bottom or top, in the style you pick.",
    status: "beta",
    keywords: ["page", "numbers", "numbering", "number", "footer", "pdf", "paginate"],
    ...pdf1,
    options: [
      {
        id: "position", label: "Where", type: "select", default: "bottom-center",
        choices: [
          { value: "bottom-center", label: "Bottom, middle" }, { value: "bottom-right", label: "Bottom, right" },
          { value: "bottom-left", label: "Bottom, left" }, { value: "top-right", label: "Top, right" },
        ],
      },
      {
        id: "style", label: "Style", type: "select", default: "n",
        choices: [{ value: "n", label: "1, 2, 3" }, { value: "page", label: "Page 1, Page 2" }, { value: "of", label: "1 / 10, 2 / 10" }],
      },
      { id: "start", label: "Start at", type: "text", default: "1", hint: "The number printed on the first page. Usually 1." },
    ],
  },
  {
    id: "watermark-pdf",
    name: "Add watermark",
    description: "Write your own text, like DRAFT or COPY, faintly across every page.",
    status: "beta",
    keywords: ["watermark", "stamp", "draft", "copy", "confidential", "text", "pdf"],
    ...pdf1,
    options: [
      { id: "text", label: "Watermark text", type: "text", default: "", placeholder: "DRAFT", hint: "English letters and numbers for now." },
      {
        id: "strength", label: "How strong", type: "select", default: "0.2",
        choices: [{ value: "0.12", label: "Very light" }, { value: "0.2", label: "Light" }, { value: "0.35", label: "Medium" }, { value: "0.55", label: "Strong" }],
      },
      {
        id: "angle", label: "Direction", type: "select", default: "diagonal",
        choices: [{ value: "diagonal", label: "Corner to corner" }, { value: "flat", label: "Straight across" }],
      },
    ],
  },
  {
    id: "add-blank-pages",
    name: "Add blank pages",
    description: "Insert empty pages at the start, the end, or between every page.",
    status: "beta",
    keywords: ["blank", "empty", "insert", "add", "page", "pages", "pdf", "notes", "print"],
    ...pdf1,
    options: [{
      id: "where", label: "Where", type: "select", default: "end",
      choices: [{ value: "end", label: "One at the end" }, { value: "start", label: "One at the start" }, { value: "between", label: "Between every page (for notes)" }],
    }],
  },
  {
    id: "pages-per-sheet",
    name: "Pages per sheet",
    description: "Put 2 or 4 pages on each sheet to print less paper.",
    status: "beta",
    keywords: ["n-up", "nup", "pages", "per", "sheet", "print", "handout", "two", "four", "save", "paper", "pdf"],
    ...pdf1,
    options: [{
      id: "per", label: "Pages on each sheet", type: "select", default: "2",
      choices: [{ value: "2", label: "2 (side by side, landscape A4)" }, { value: "4", label: "4 (2 by 2, portrait A4)" }],
    }],
  },
  {
    id: "page-size",
    name: "Change page size",
    description: "Make every page A4, Letter or another paper size. Content is scaled to fit, never cut.",
    status: "beta",
    keywords: ["page", "size", "paper", "a4", "letter", "legal", "a5", "a3", "resize", "scale", "fit", "pdf", "print"],
    ...pdf1,
    options: [{
      id: "size", label: "Paper size", type: "select", default: "a4",
      choices: [
        { value: "a4", label: "A4" }, { value: "letter", label: "US Letter" }, { value: "legal", label: "US Legal" },
        { value: "a5", label: "A5" }, { value: "a3", label: "A3" },
      ],
    }],
  },
  {
    id: "strip-metadata",
    name: "Remove PDF metadata",
    description: "Clear the title, author, creator, dates and similar details stored in a PDF. Not a full clean-up.",
    status: "beta",
    keywords: ["metadata", "author", "title", "properties", "privacy", "clean", "remove", "pdf", "info"],
    ...pdf1,
  },
  {
    // The editor in the PDF reader saves through this. It is not a tool of its own, so it is hidden from lists.
    id: "edit-pdf",
    name: "Edit PDF",
    description: "Draw text boxes, cover patches and highlights onto a PDF.",
    status: "beta",
    keywords: ["edit", "text", "cover", "whiteout", "highlight"],
    hidden: true,
    ...pdf1,
  },
];

/** Tools people can see and pick. */
export const tools: ToolMeta[] = registered.filter((t) => !t.hidden);

/** Finds any tool by id, including hidden ones (the background worker needs those). */
export const getTool = (id: string): ToolMeta | undefined => registered.find((t) => t.id === id);
export const allTools = registered;

/** Every word typed must appear in the name, description or a keyword. Empty query returns everything. */
export function searchTools(query: string, list: ToolMeta[] = tools): ToolMeta[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return list;
  return list.filter((t) => {
    const hay = `${t.name} ${t.description} ${t.keywords.join(" ")}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

/** Main grid = Stable only. Everything else goes to the labeled Early Access section. */
export function splitByStatus(list: ToolMeta[]): { stable: ToolMeta[]; early: ToolMeta[] } {
  return { stable: list.filter((t) => t.status === "stable"), early: list.filter((t) => t.status !== "stable") };
}
