// Packs dist/ into one self-contained HTML file (for a quick test link).
// Usage: node tools/single-file.mjs <out.html>
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
const dir = new URL("../dist/assets/", import.meta.url);
const files = readdirSync(dir);
const js = readFileSync(new URL(files.find((f) => f.endsWith(".js")), dir), "utf8");
const css = readFileSync(new URL(files.find((f) => f.endsWith(".css")), dir), "utf8");
if (/<\/script/i.test(js)) throw new Error("bundle contains </script");
const html = `<title>Alpine Golf 3D</title>
<meta name="claude:viewport-fit-sides" content="cover">
<style>${css}</style>
<div id="app"></div>
<script type="module">${js}</script>
`;
writeFileSync(process.argv[2], html);
console.log("wrote", process.argv[2], (html.length / 1024).toFixed(0), "KB");
