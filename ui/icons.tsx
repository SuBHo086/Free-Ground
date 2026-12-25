// Line icons drawn here as SVG paths (24 x 24, 2 px round strokes), so they look the same on every phone and computer
// and nothing is downloaded. They take the text colour around them.
const FILE = "M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z M14 3v6h6";
const PATHS: Record<string, string> = {
  file: FILE,
  search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z M21 21l-4.3-4.3",
  trash: "M3 6h18 M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2 M6 6l1 14a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-14 M10 11v6 M14 11v6",
  folder: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
  read: "M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z",
  phone: "M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z M12 18h.01",
  merge: "M4 4h6v16H4z M14 4h6v16h-6z M10 12h4",
  compress: "M4 14h6v6 M3 21l7-7 M20 10h-6V4 M21 3l-7 7",
  shrink: "M3 3l6 6 M9 4v5H4 M21 21l-6-6 M15 20v-5h5",
  split: "M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M20 4 8.1 15.9 M14.5 14.5 20 20 M8.1 8.1 12 12",
  extract: `${FILE} M9 15h6 M13 12l3 3-3 3`,
  remove: `${FILE} M9 15h6`,
  addpage: `${FILE} M12 12v6 M9 15h6`,
  text: `${FILE} M8 13h8 M8 17h5`,
  rotate: "M21 12a9 9 0 1 1-2.6-6.4L21 8 M21 3v5h-5",
  reverse: "M7 21V3 M3 7l4-4 4 4 M17 3v18 M21 17l-4 4-4-4",
  image: "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z M21 15l-5-5L5 21 M7 9a2 2 0 1 0 4 0 2 2 0 0 0-4 0",
  images: "M8 3h11a2 2 0 0 1 2 2v11 M5 7h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z M3 18l4-4 4 4 M15 17l-2-2",
  convert: "M7 4 3 8l4 4 M3 8h18 M17 20l4-4-4-4 M21 16H3",
  hidden: "M3 3l18 18 M10.6 5.1A10 10 0 0 1 12 5c5 0 9 4.5 10 7-.4 1-1.2 2.3-2.3 3.5 M6.6 6.6C4.3 8 2.7 10.2 2 12c1 2.5 5 7 10 7 1.9 0 3.6-.6 5-1.6 M9.9 9.9a3 3 0 0 0 4.2 4.2",
  crop: "M6 2v14a2 2 0 0 0 2 2h14 M18 22V8a2 2 0 0 0-2-2H2",
  eraser: "M7 21h12 M5.5 13.5 13 6a2 2 0 0 1 2.8 0l3.2 3.2a2 2 0 0 1 0 2.8L12 19H8l-2.5-2.5a2 2 0 0 1 0-3z M9 10l5 5",
  hash: "M4 9h16 M4 15h16 M10 3 8 21 M16 3l-2 18",
  drop: "M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z",
  grid: "M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z",
  resize: "M21 3l-7 7 M15 3h6v6 M3 21l7-7 M9 21H3v-6",
  back: "M15 18l-6-6 6-6",
  info: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 16v-4 M12 8h.01",
  check: "M20 6 9 17l-5-5",
  up: "M18 15l-6-6-6 6",
  down: "M6 9l6 6 6-6",
  close: "M18 6 6 18 M6 6l12 12",
  undo: "M9 14 4 9l5-5 M4 9h10.5a5.5 5.5 0 0 1 0 11H11",
  redo: "M15 14l5-5-5-5 M20 9H9.5a5.5 5.5 0 0 0 0 11H13",
  minus: "M5 12h14",
  plus: "M12 5v14 M5 12h14",
  pencil: "M17 3a2.8 2.8 0 0 1 4 4L7.5 20.5 2 22l1.5-5.5z",
  menu: "M4 6h16 M4 12h16 M4 18h16",
  more: "M5 12h.01 M12 12h.01 M19 12h.01",
  pointer: "M4 4l7 17 2.5-7.5L21 11z",
  type: "M4 7V4h16v3 M9 20h6 M12 4v16",
  box: "M4 6h16v12H4z",
  copy: "M10 8h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2z M4 16a2 2 0 0 1-1-2V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 1",
  paste: "M9 3h6v4H9z M15 5h2a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2",
  shapes: "M3 13h8v8H3z M17.5 21a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z M12 2l4.5 8h-9z",
  "s-rect": "M3 5h18v14H3z",
  "s-ellipse": "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z",
  "s-triangle": "M12 4l9 16H3z",
  "s-star": "M12 3l2.7 6 6.3.7-4.7 4.3 1.3 6.5L12 17.200l-5.600 3.300L7.700 14 3 9.700 9.300 9z",
  "s-line": "M4 20 20 4",
  "s-arrow": "M5 19 19 5 M9 5h10v10",
  "s-tick": "M4 13l5 6L20 5",
  "s-pen": "M3 17c3-9 6-12 8-10s-5 9-2 10 5-7 8-6-1 6 4 5",
  marker: "M9 11l-6 6v3h9l3-3 M22 12l-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4",
};

export function Icon({ name, size = 20 }: { name: string; size?: number }) {
  return (
    <svg className="ic" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name === "more" ? 3 : 2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={PATHS[name] ?? FILE} />
    </svg>
  );
}
