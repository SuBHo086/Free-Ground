import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { VERSION } from "./version";

it("the website, the installer and all three apps carry the same version", () => {
  const found = [
    ["package.json", /"version": "([^"]+)"/], ["site/release.js", /VERSION = "([^"]+)"/], ["src-tauri/tauri.conf.json", /"version": "([^"]+)"/],
    ["src-tauri/Cargo.toml", /^version = "([^"]+)"/m], ["installer/free-ground.iss", /AppVersion "([^"]+)"/], ["android/app/build.gradle", /versionName "([^"]+)"/],
  ].map(([f, re]) => [f, (re as RegExp).exec(readFileSync(f as string, "utf8"))?.[1]]);
  expect(found).toEqual(found.map(([f]) => [f, VERSION]));
});
