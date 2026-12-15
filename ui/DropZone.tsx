import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { formatSize } from "./format";
import { Icon } from "./icons";
import { FileIcon } from "./FileIcon";

interface Props {
  accept: string[];
  multiple: boolean;
  onFiles: (files: File[]) => void;
  hero?: boolean;
  /** Files already chosen: the box then says so (name, green check, Ready) and offers Change. */
  picked?: File[];
  /** Where to scroll for the next step, e.g. the list of tools for the file. */
  nextId?: string;
}

/** One drop zone: drag and drop, paste (Ctrl+V), or Choose file. Nothing is uploaded anywhere. */
export function DropZone({ accept, multiple, onFiles, hero, picked, nextId }: Props) {
  const [over, setOver] = useState(false);

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? []);
      if (files.length) onFiles(files);
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [onFiles]);

  const word = multiple ? "files" : "a file";
  const input = (
    <input
      type="file"
      className="vh"
      multiple={multiple}
      // Android pickers hide files whose type they cannot map from an extension: show everything there, unsupported files get a clear message anyway.
      accept={Capacitor.isNativePlatform() ? undefined : accept.join(",")}
      onChange={(e) => { onFiles(Array.from(e.target.files ?? [])); e.target.value = ""; }}
    />
  );
  const drag = {
    onDragOver: (e: React.DragEvent) => { e.preventDefault(); setOver(true); },
    onDragLeave: () => setOver(false),
    onDrop: (e: React.DragEvent) => { e.preventDefault(); setOver(false); onFiles(Array.from(e.dataTransfer.files)); },
  };

  if (picked?.length) {
    const one = picked.length === 1;
    return (
      <div className={`drop drop-ready${hero ? " hero-drop" : ""}${over ? " drop-over" : ""}`} {...drag} aria-live="polite">
        <span className="ready-check" aria-hidden="true"><Icon name="check" size={26} />{one && <span className="ready-type"><FileIcon name={picked[0]!.name} size={30} /></span>}</span>
        <p className="ready-name">{one ? picked[0]!.name : `${picked.length} files`}</p>
        <p className="ready-line"><strong>Ready</strong> · {formatSize(picked.reduce((s, f) => s + f.size, 0))}</p>
        <div className="ready-actions">
          {nextId && <button className="btn primary" onClick={() => document.getElementById(nextId)?.scrollIntoView({ behavior: "smooth", block: "start" })}>Choose what to do <Icon name="down" size={18} /></button>}
          <label className="btn pick">Change {one ? "file" : "files"}{input}</label>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`drop${hero ? " hero-drop" : ""}${over ? " drop-over" : ""}`}
      {...drag}
    >
      {hero && (
        <div className="stack" aria-hidden="true"><span>DOC</span><span>PDF</span><span>JPG</span></div>
      )}
      <p className="drop-title">Drop {word} {hero ? "anywhere in this box" : "here"}</p>
      <p className="drop-hint">or paste with Ctrl+V. Nothing is uploaded.</p>
      {/* A real <label> around the input: the browser opens the picker itself (no script click needed). */}
      <label className={`btn primary pick${hero ? " big" : ""}`}>
        Choose {multiple ? "files" : "file"}
        {input}
      </label>
    </div>
  );
}
