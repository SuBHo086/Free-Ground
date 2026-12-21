// Core contract: every tool is a pure function from files to files. No UI in here.

export type ToolStatus = "stable" | "beta" | "alpha";
export type Platform = "web" | "extension" | "desktop" | "mobile";

export interface FileInput {
  name: string;
  data: Uint8Array;
}

export interface FileOutput {
  name: string;
  data: Uint8Array;
  mime: string;
  /** Something the user should know about this result (shown next to it), e.g. "could not reach 200 KB". */
  note?: string;
  /** The tool could not improve this file and gives it back exactly as it was (e.g. a PDF that is already as small as it gets). */
  unchanged?: boolean;
}

export interface ToolContext {
  onProgress?: (fraction: number) => void;
}

export type ToolRun = (files: FileInput[], options: unknown, ctx: ToolContext) => Promise<FileOutput[]>;

/** One input the tool page shows before running. Values reach the tool as strings in `options[id]`. */
export interface OptionField {
  id: string;
  label: string;
  type: "text" | "select" | "slider";
  default: string;
  hint?: string;
  placeholder?: string;
  choices?: { value: string; label: string }[];
  /** Slider only: range, step and what the two ends mean. The value reaches the tool as a string like "35". */
  slider?: { min: number; max: number; step: number; minLabel: string; maxLabel: string };
  /** Slider only: one-tap choices (Best, Smart, Strong...) that set the slider to a value. */
  presets?: { label: string; value: string }[];
  /** Rarely needed: shown under "More options", closed by default. */
  advanced?: boolean;
  /** Show this field only while another field has one of these values (e.g. quality only for level "smart"). */
  showIf?: { id: string; values: string[] };
}

export interface ToolMeta {
  id: string;
  name: string;
  description: string;
  status: ToolStatus;
  keywords: string[];
  platforms: Platform[];
  /** accepted file extensions, lower case, with the dot */
  accept: string[];
  minFiles: number;
  multiple: boolean;
  options?: OptionField[];
  /** Used by another screen (the editor), not offered as a tool of its own: left out of the home grid, search and tool lists. */
  hidden?: boolean;
  /** The tool page runs the tool in the background as the options change and shows the real resulting size before the user presses the button. */
  livePreview?: boolean;
  // The tool's code is NOT referenced here, so the main app never carries it.
  // Convention: the code lives in core/tools/<id>.ts and exports `run` (the worker finds it by id).
}
