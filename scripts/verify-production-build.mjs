#!/usr/bin/env node
/**
 * Production build guard. Rejects an E2E-enabled build and scans the build
 * output for synthetic fixture identifiers before anything is deployed.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const errors = [];

if (process.env.NEXT_PUBLIC_E2E_FIXTURES === "1") {
  errors.push("NEXT_PUBLIC_E2E_FIXTURES=1 is an E2E-only build and must not be deployed.");
}

const markers = ["e2e-sid-lys", "e2e-total-lys", "e2e-amen-requirement", "e2e-synthetic"];
const roots = [".next/static", ".next/server"];

function walk(dir) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    const stat = statSync(path);
    if (stat.isDirectory()) {
      walk(path);
      continue;
    }
    if (!/\.(js|mjs|json|html|rsc)$/.test(entry)) continue;
    const text = readFileSync(path, "utf8");
    for (const marker of markers) {
      if (text.includes(marker)) errors.push(`Synthetic fixture marker "${marker}" found in ${path}`);
    }
  }
}

for (const root of roots) walk(root);

if (errors.length > 0) {
  console.error("Production guard failed:");
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log("Production guard passed: no E2E fixture configuration or synthetic markers in .next output.");
