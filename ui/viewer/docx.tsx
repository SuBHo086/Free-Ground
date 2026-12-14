import { SafeBody } from "./safehtml";

// Word documents arrive as HTML text from the converter, and are drawn through the safe-tag list (safehtml.tsx).
// Only pictures stored inside the document itself (data:image) are shown.
const DATA_IMAGE = /^data:image\/(png|jpe?g|gif|webp);base64,/i;

export function Docx({ html }: { html: string }) {
  const doc = new DOMParser().parseFromString(html, "text/html"); // inert: scripts in it never run
  return <SafeBody root={doc.body} img={(src) => (DATA_IMAGE.test(src) ? src : null)} />;
}
