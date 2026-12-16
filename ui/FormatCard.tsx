import type { Format } from "./shelf";

/** Three sheets of paper with the format's name on them, in the format's colour. */
export function FormatArt({ f, size = 1 }: { f: Format; size?: number }) {
  return (
    <svg width={120 * size} height={78 * size} viewBox="0 0 120 78" fill="none" stroke={`var(--s${f.tone})`} strokeWidth="1.6" aria-hidden="true">
      <rect x="30" y="10" width="62" height="58" rx="7" transform="rotate(-6 60 40)" fill={`var(--p${f.tone})`} />
      <rect x="26" y="8" width="64" height="60" rx="7" fill={`var(--p${f.tone})`} />
      <rect x="34" y="14" width="64" height="60" rx="7" fill="var(--surface)" opacity=".55" />
      <text x="60" y="44" textAnchor="middle" fontSize="12" fontWeight="700" fill={`var(--s${f.tone})`} stroke="none" fontFamily="monospace">{f.art}</text>
    </svg>
  );
}

export function FormatCard({ f, count }: { f: Format; count: number }) {
  return (
    <a className="fold" href={`#/format/${f.id}`}>
      <span className="fold-art" style={{ background: `var(--p${f.tone})` }}><FormatArt f={f} /></span>
      <span className="fold-t">
        <b>{f.name}</b>
        <small>{f.blurb}</small>
        <small className="fold-n">{count} {count === 1 ? "tool" : "tools"}</small>
      </span>
    </a>
  );
}
