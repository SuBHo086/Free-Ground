import { all, entries, kids, parseXml, resolvePath, entry } from "./zipfile";

// PowerPoint (.pptx) = a ZIP of XML. We read the words, tables and pictures of each slide in reading order, plus the
// speaker notes. We do NOT redraw the slide design, so the layout will differ from PowerPoint.

export type Block = { t: "p"; text: string; level: number } | { t: "img"; path: string; alt: string } | { t: "table"; rows: string[][] };
export interface Slide { title: string; blocks: Block[]; notes: string }
export interface Pptx { slides: Slide[]; read: (path: string) => Uint8Array | null }

const R_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

/** Text of one paragraph: runs, fields and line breaks in order. */
function paraText(p: Element): string {
  let s = "";
  for (const c of kids(p)) {
    if (c.localName === "r" || c.localName === "fld") s += all(c, "t").map((t) => t.textContent ?? "").join("");
    else if (c.localName === "br") s += "\n";
  }
  return s;
}

const placeholder = (sp: Element) => all(sp, "ph")[0]?.getAttribute("type") ?? "";

function rels(parts: Record<string, Uint8Array>, forPart: string): Map<string, { target: string; type: string }> {
  const dir = forPart.split("/").slice(0, -1).join("/");
  const file = forPart.split("/").pop()!;
  const b = parts[`${dir}/_rels/${file}.rels`];
  const m = new Map<string, { target: string; type: string }>();
  if (b) for (const r of all(parseXml(b), "Relationship")) m.set(r.getAttribute("Id") ?? "", { target: resolvePath(forPart, r.getAttribute("Target") ?? ""), type: r.getAttribute("Type") ?? "" });
  return m;
}

function walk(tree: Element, r: Map<string, { target: string; type: string }>, out: Slide) {
  for (const el of kids(tree)) {
    switch (el.localName) {
      case "sp": {
        const type = placeholder(el);
        if (type === "sldNum" || type === "dt" || type === "ftr") break;
        const body = kids(el, "txBody")[0];
        if (!body) break;
        const paras = kids(body, "p");
        if (type === "title" || type === "ctrTitle") out.title += paras.map(paraText).join(" ").trim();
        else for (const p of paras) { const text = paraText(p); if (text.trim()) out.blocks.push({ t: "p", text, level: Number(kids(p, "pPr")[0]?.getAttribute("lvl") ?? 0) || 0 }); }
        break;
      }
      case "pic": {
        const id = all(el, "blip")[0]?.getAttributeNS(R_NS, "embed");
        const target = id ? r.get(id)?.target : undefined;
        if (target) out.blocks.push({ t: "img", path: target, alt: all(el, "cNvPr")[0]?.getAttribute("descr") ?? "" });
        break;
      }
      case "graphicFrame": {
        const tbl = all(el, "tbl")[0];
        if (tbl) out.blocks.push({ t: "table", rows: kids(tbl, "tr").map((tr) => kids(tr, "tc").map((tc) => (kids(tc, "txBody")[0] ? kids(kids(tc, "txBody")[0]!, "p").map(paraText).join(" ").trim() : ""))) });
        break;
      }
      case "grpSp":
        walk(el, r, out);
        break;
    }
  }
}

export function openPptx(data: Uint8Array): Pptx {
  // Unpack only the XML parts (pictures stay packed until they are shown).
  const parts = entries(data, (n) => n.startsWith("ppt/") && /\.(xml|rels)$/.test(n));
  const pres = parts["ppt/presentation.xml"];
  if (!pres) throw new Error("not a PPTX");
  const presRels = rels(parts, "ppt/presentation.xml");
  const slides: Slide[] = [];
  for (const id of all(parseXml(pres), "sldId")) {
    const slidePath = presRels.get(id.getAttributeNS(R_NS, "id") ?? "")?.target;
    const bytes = slidePath ? parts[slidePath] : undefined;
    if (!slidePath || !bytes) continue;
    const r = rels(parts, slidePath);
    const slide: Slide = { title: "", blocks: [], notes: "" };
    const tree = all(parseXml(bytes), "spTree")[0];
    if (tree) walk(tree, r, slide);
    const notesPath = [...r.values()].find((v) => v.type.endsWith("/notesSlide"))?.target;
    const notes = notesPath ? parts[notesPath] : undefined;
    if (notes) {
      const nt = all(parseXml(notes), "sp").filter((sp) => placeholder(sp) === "body");
      slide.notes = nt.flatMap((sp) => (kids(sp, "txBody")[0] ? kids(kids(sp, "txBody")[0]!, "p").map(paraText) : [])).filter((t) => t.trim()).join("\n");
    }
    slides.push(slide);
  }
  return { slides, read: (p) => entry(data, p) };
}
