import { splitByStatus } from "../core/registry";
import type { ToolMeta } from "../core/types";
import { BackLink } from "./BackLink";
import { FormatArt } from "./FormatCard";
import { pickToHome } from "./pickFiles";
import { formatById, readerFor, readerOpens, toolsForFormat } from "./shelf";
import { EARLY_NOTICE } from "./Home";
import { ToolCard } from "./ToolCard";
import { Icon } from "./icons";

/** One format on the shelf: its tools, the stable ones first, early-access ones in their own labelled section. */
export function FormatPage({ id }: { id: string }) {
  const f = formatById(id);
  if (!f) return <main><BackLink /><p className="empty">That shelf does not exist.</p></main>;
  const { stable, early } = splitByStatus([...(readerOpens(f) ? [readerFor(f)] : []), ...toolsForFormat(f)]);
  const n = stable.length + early.length;
  const card = (t: ToolMeta) => <ToolCard key={t.id} tool={t} href={t.id === "reader" ? (f.id === "pdf" ? "#/view" : "#/open") : undefined} />;
  return (
    <main>
      <BackLink fallback="#/" />
      <section className="fp-hero" style={{ background: `var(--p${f.tone})` }}>
        <FormatArt f={f} size={1.1} />
        <div className="fp-title">
          <h1 className="display">{f.name}</h1>
          <p className="sub">{n} {n === 1 ? "tool" : "tools"} · {f.blurb.toLowerCase()} · everything stays on this device</p>
        </div>
        <label className="btn primary fp-choose">
          <Icon name="plus" size={16} /> Choose {f.id === "pdf" ? "a PDF" : "a file"}
          <input className="vh" type="file" accept={f.exts.join(",")} multiple onChange={(e) => { pickToHome([...(e.target.files ?? [])]); e.target.value = ""; }} />
        </label>
      </section>
      {stable.length > 0 && <div className="grid fp-grid">{stable.map(card)}</div>}
      {early.length > 0 && (
        <section aria-label="Early access tools">
          <h2>Early Access</h2>
          <p className="notice">{EARLY_NOTICE}</p>
          <div className="grid fp-grid">
            {early.map(card)}
          </div>
        </section>
      )}
    </main>
  );
}
