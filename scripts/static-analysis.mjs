#!/usr/bin/env node
/**
 * Local static analysis for Port of Call.
 * ESLint is not installed in this tree. This script is a deterministic, offline
 * check of production TypeScript/JavaScript for a fixed set of unsafe patterns.
 * It does not replace tsc --noEmit.
 */
import fs from "node:fs";
import path from "node:path";

const ROOTS = ["src", "scripts"];
const EXTS = new Set([".ts", ".js", ".mjs"]);

const RULES = [
  { id: "no-eval", re: /\beval\s*\(/ },
  { id: "no-new-function", re: /\bnew\s+Function\s*\(/ },
  { id: "no-inner-html", re: /\.innerHTML\b/ },
  { id: "no-dangerous-html", re: /dangerouslySetInnerHTML/ },
  { id: "no-child-process", re: /child_process/ },
  { id: "no-document-write", re: /document\.write\s*\(/ },
  { id: "no-explicit-any", re: /(?::\s*any|(?:^|[^A-Za-z0-9_])as\s+any|<any>)(?![A-Za-z0-9_])(?!\s+[A-Za-z])/ },
  { id: "no-hardcoded-secret", re: /(?:api[_-]?key|secret|password|passwd|token)\s*[:=]\s*["'][^"']{12,}["']/i },
];

const findings = [];
let filesScanned = 0;

function walk(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p);
    else if (ent.isFile() && EXTS.has(path.extname(ent.name)) && ent.name !== "static-analysis.mjs") scan(p);
  }
}

function scan(file) {
  filesScanned += 1;
  const lines = fs.readFileSync(file, "utf8").split(/\n/);
  lines.forEach((line, idx) => {
    for (const rule of RULES) {
      if (rule.re.test(line)) findings.push({ file, line: idx + 1, rule: rule.id, text: line.trim().slice(0, 160) });
    }
    const urls = line.match(/http:\/\/[^\s"'`)>]+/g) ?? [];
    for (const url of urls) {
      if (url.startsWith("http://www.sitemaps.org/")) continue;
      findings.push({ file, line: idx + 1, rule: "no-http-url", text: url });
    }
  });
}

for (const root of ROOTS) {
  if (!fs.existsSync(root)) {
    console.error("missing root: " + root);
    process.exit(2);
  }
  walk(root);
}

if (findings.length) {
  for (const f of findings) console.error(f.file + ":" + f.line + " " + f.rule + " " + f.text);
  console.error("static-analysis: " + findings.length + " finding(s) in " + filesScanned + " files");
  process.exit(1);
}

console.log("static-analysis: 0 errors in " + filesScanned + " files (" + ROOTS.join(", ") + ")");
console.log("rules: " + RULES.map((r) => r.id).join(", ") + ", no-http-url (sitemap namespace allowed)");
