import { canGoBack, goBack } from "./nav";

/** The "← Back" link at the top of a screen. Goes back to the page you came from; on a fresh start it says "All tools". */
export function BackLink({ fallback = "#/", label }: { fallback?: string; label?: string }) {
  return (
    <a className="back" href={fallback} onClick={(e) => { if (canGoBack()) { e.preventDefault(); goBack(fallback); } }}>
      ← {label ?? (canGoBack() ? "Back" : "All tools")}
    </a>
  );
}
