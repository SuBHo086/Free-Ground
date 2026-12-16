import { useEffect } from "react";
import { canBrowse } from "./allfiles";
import { setBarForced, useBarForced } from "./dockStore";
import { Icon } from "./icons";
import { pickToHome } from "./pickFiles";
import { requestSearchFocus } from "./searchStore";

/** Android app: Browse (your documents), Open (+, pick a file), Search. Folds away on tool pages and in the PDF reader. */
export function BottomBar({ hash }: { hash: string }) {
  const forced = useBarForced();
  const onTool = hash.startsWith("#/tool/");
  const show = canBrowse && hash !== "#/view" && (!onTool || forced); // the reader has its own bar
  useEffect(() => {
    document.body.classList.toggle("has-bar", show);
    return () => document.body.classList.remove("has-bar");
  }, [show]);
  if (!show) return null;
  const browsing = hash === "#/browse" || hash === "#/trash";
  const search = () => {
    if (location.hash !== "" && location.hash !== "#/") location.hash = "#/";
    setTimeout(requestSearchFocus, 80); // after Home has drawn
  };
  return (
    <nav className="bbar" aria-label="Main">
      {onTool && <button className="bbar-down" aria-label="Back to the action button" onClick={() => setBarForced(false)}><Icon name="down" size={16} /></button>}
      <a className={`bb${browsing ? " on" : ""}`} href="#/browse" aria-current={browsing ? "page" : undefined}><Icon name="folder" /><span>Browse</span></a>
      <label className="bb bb-plus">
        <span className="bb-fab"><Icon name="plus" size={24} /></span>
        <span>Open</span>
        <input className="vh" type="file" multiple onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; pickToHome(f); }} />
      </label>
      <button className="bb" onClick={search}><Icon name="search" /><span>Search</span></button>
    </nav>
  );
}
