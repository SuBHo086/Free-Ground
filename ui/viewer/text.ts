/** Turn file bytes into text. UTF-8 (with or without a BOM) and UTF-16 are read properly; old Windows files fall back to Windows-1252. */
export function decodeText(d: Uint8Array): string {
  if (d[0] === 0xff && d[1] === 0xfe) return new TextDecoder("utf-16le").decode(d.subarray(2));
  if (d[0] === 0xfe && d[1] === 0xff) return new TextDecoder("utf-16be").decode(d.subarray(2));
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(d);
  } catch {
    return new TextDecoder("windows-1252").decode(d);
  }
}

/**
 * Edited text back into file bytes (UTF-8). The edit box drops the file's Windows line endings and its "this is Unicode"
 * mark; both are put back, because Excel shows Hindi in a CSV as garbage without the mark.
 */
export function encodeText(text: string, was: Uint8Array): Uint8Array<ArrayBuffer> {
  const mark = (was[0] === 0xef && was[1] === 0xbb && was[2] === 0xbf) || (was[0] === 0xff && was[1] === 0xfe) || (was[0] === 0xfe && was[1] === 0xff);
  const lines = text.replace(/\r\n?/g, "\n");
  return new TextEncoder().encode((mark ? "\ufeff" : "") + (decodeText(was).includes("\r\n") ? lines.replace(/\n/g, "\r\n") : lines));
}

/**
 * A web page file made safe to show. <link rel="preconnect"> and "dns-prefetch" contact a server even though our CSP blocks
 * every request, so a file could tell its author it was opened. Such tags become <bgsound>, a tag browsers ignore.
 * Done on the raw text, not a parsed copy: a tag can only start with these exact letters, so there is no way to disguise one.
 * A frame's own page (srcdoc) could hide the same tags in coded letters, so frames become inert <template>s.
 * Pressing a link also contacts its server (the page itself is then blocked), so links become plain underlined text (<ins>).
 */
export const quietHtml = (html: string): string =>
  html.replace(/<(?:link|meta|area)(?=[\s/>])/gi, "<bgsound").replace(/<(\/?)iframe(?=[\s/>])/gi, "<$1template").replace(/<(\/?)a(?=[\s/>])/gi, "<$1ins");

/** Split CSV/TSV text into rows. Handles "quoted, fields", "" for a quote, and line breaks inside quotes. */
export function parseCsv(text: string, delim: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const t = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!;
    if (quoted) {
      if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
      else cell += c;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === delim) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      rows.push(row); row = [];
    } else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

/** Comma, semicolon (common in India/Europe Excel exports) or tab: whichever the first line uses most. */
export function guessDelimiter(text: string, name: string): string {
  if (/\.tsv$/i.test(name)) return "\t";
  const first = text.split(/\r?\n/, 1)[0] ?? "";
  const count = (ch: string) => first.split(ch).length - 1;
  const best = [",", ";", "\t"].map((d) => [d, count(d)] as const).sort((a, b) => b[1] - a[1])[0]!;
  return best[1] > 0 ? best[0] : ",";
}
