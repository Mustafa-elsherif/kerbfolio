import { cpSync, readFileSync, writeFileSync } from "node:fs";
cpSync("web", "dist", { recursive: true });
writeFileSync(
  "dist/version.json",
  JSON.stringify({
    version: JSON.parse(readFileSync("package.json")).version,
    commit: process.env.GITHUB_SHA || "local",
  }),
);
