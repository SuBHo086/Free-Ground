import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";

interface Props {
  accept: string[];
  multiple: boolean;
  onFiles: (files: File[]) => void;
  hero?: boolean;
}

/** One drop zone: drag and drop, paste (Ctrl+V), or Choose file. Nothing is uploaded anywhere. */
export function DropZone({ accept, multiple, onFiles, hero }: Props) {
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
  return (
    <div
      className={`drop${hero ? " hero-drop" : ""}${over ? " drop-over" : ""}`}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); onFiles(Array.from(e.dataTransfer.files)); }}
    >
      {hero && (
        <div className="stack" aria-hidden="true"><span>DOC</span><span>PDF</span><span>JPG</span></div>
      )}
      <p className="drop-title">Drop {word} {hero ? "anywhere in this box" : "here"}</p>
      <p className="drop-hint">or paste with Ctrl+V. Nothing is uploaded.</p>
      {/* A real <label> around the input: the browser opens the picker itself (no script click needed). */}
      <label className={`btn primary pick${hero ? " big" : ""}`}>
        Choose {multiple ? "files" : "file"}
        <input
          type="file"
          className="vh"
          multiple={multiple}
          // Android pickers hide files whose type they cannot map from an extension: show everything there, unsupported files get a clear message anyway.
          accept={Capacitor.isNativePlatform() ? undefined : accept.join(",")}
          onChange={(e) => { onFiles(Array.from(e.target.files ?? [])); e.target.value = ""; }}
        />
      </label>
    </div>
  );
}
