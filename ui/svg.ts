// Draw an SVG file as a PNG picture, on the main screen (browsers cannot read SVG inside a background worker).
// Safe by design: an SVG shown through <img> never runs scripts and never loads anything from outside.

/** Width and height of the drawing: its own size if it has one, else its viewBox shape. */
function svgShape(text: string, img: HTMLImageElement): [number, number] {
  if (img.naturalWidth > 0 && img.naturalHeight > 0) return [img.naturalWidth, img.naturalHeight];
  const root = new DOMParser().parseFromString(text, "image/svg+xml").documentElement;
  const vb = root.getAttribute("viewBox")?.trim().split(/[\s,]+/).map(Number);
  if (vb && vb.length === 4 && vb[2]! > 0 && vb[3]! > 0) return [vb[2]!, vb[3]!];
  return [1, 1];
}

export async function svgToPng(file: File, longest: number): Promise<Uint8Array> {
  const text = await file.text();
  const url = URL.createObjectURL(new Blob([text], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.src = url;
    try {
      await img.decode();
    } catch {
      throw new Error(`"${file.name}" could not be read as an SVG drawing. It may be damaged.`);
    }
    const [w, h] = svgShape(text, img);
    const s = longest / Math.max(w, h);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w * s));
    canvas.height = Math.max(1, Math.round(h * s));
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/png"));
    canvas.width = 0; // free the pixels now
    if (!blob) throw new Error(`"${file.name}" could not be drawn. Try a smaller size.`);
    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    URL.revokeObjectURL(url);
  }
}
