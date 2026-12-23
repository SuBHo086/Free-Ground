// Writes licences/THIRD-PARTY.txt: every library inside the apps, with its licence. Run after changing a dependency:
//   node scripts/licences.mjs     (reads only what is already on this computer)
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";

const { dependencies } = JSON.parse(readFileSync("package.json", "utf8"));
const names = [...Object.keys(dependencies), "scheduler"].filter((n) => n !== "mupdf").sort();
const parts = names.map((n) => {
  const dir = `node_modules/${n}`, p = JSON.parse(readFileSync(`${dir}/package.json`, "utf8"));
  const file = readdirSync(dir).find((f) => /^licen[cs]e/i.test(f));
  const text = file ? readFileSync(`${dir}/${file}`, "utf8").replace(/\r\n/g, "\n").trim() : `Licence: ${p.license}. Author: ${p.author?.name ?? p.author ?? "see package"}.`;
  return `${n} ${p.version} (${p.license})\n\n${text}`;
});
const meta = JSON.parse(execFileSync("cargo", ["metadata", "--format-version", "1", "--offline", "--filter-platform", "x86_64-pc-windows-msvc", "--manifest-path", "src-tauri/Cargo.toml"], { maxBuffer: 1e9, encoding: "utf8" }));
const crates = meta.packages.filter((p) => p.source).map((p) => `${p.name} ${p.version} (${p.license ?? "see its licence file"})`).sort();
const fonts = existsSync("public/licenses/fonts") ? readdirSync("public/licenses/fonts").map((f) => f.replace(".txt", "")) : [];
writeFileSync("licences/THIRD-PARTY.txt", [
  "Libraries used by Free Ground\n\nMuPDF (AGPL-3.0-or-later, Copyright (C) Artifex Software) is covered by the licence shown above.",
  ...parts,
  `Fonts (SIL Open Font License 1.1; Roboto Slab: Apache License 2.0). Each font's own licence is in the app's licenses/fonts folder.\n\n${fonts.join(", ")}`,
  `Windows app: Rust libraries\n\n${crates.join("\n")}`,
].join("\n\n" + "=".repeat(70) + "\n\n") + "\n");
console.log(`${names.length} packages, ${crates.length} crates`);
