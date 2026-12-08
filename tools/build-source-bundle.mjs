/*
 * Builds docs/MealPrep_SourceBundle.html: one self-contained page holding every text
 * source file with its original relative path, plus a checksum inventory of binary assets.
 * Upload that single file to an AI assistant when requesting future changes.
 *
 * Run from the project folder:  node tools/build-source-bundle.mjs
 * Run it last, after every other file is final. The bundle excludes itself.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative, extname, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = 'docs/MealPrep_SourceBundle.html';
const TEXT = new Set(['.html', '.css', '.js', '.mjs', '.json', '.md', '.webmanifest', '.txt']);
const SKIP = new Set(['node_modules', '.git']);
/* Generated pages that are built separately and must not be embedded in the bundle. */
const SKIP_FILES = new Set(['docs/MealPrep_Editor.html']);

const files = [];
(function walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const full = join(dir, e.name);
    if (e.isDirectory()) walk(full);
    else {
      const rel = relative(root, full).split(sep).join('/');
      if (!SKIP_FILES.has(rel)) files.push(rel);
    }
  }
})(root);
files.sort();

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const text = files.filter((f) => f !== OUT && TEXT.has(extname(f)));
const binary = files.filter((f) => f !== OUT && !TEXT.has(extname(f)));

const inventory = binary.map((f) => {
  const b = readFileSync(join(root, f));
  return `<li><code>${esc(f)}</code> · ${b.length} bytes · SHA-256 <code>${createHash('sha256').update(b).digest('hex')}</code></li>`;
}).join('');

const sections = text.map((f) => {
  const body = readFileSync(join(root, f), 'utf8');
  return `<details><summary><code>${esc(f)}</code> · ${body.length} characters</summary><pre>${esc(body)}</pre></details>`;
}).join('\n');

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MealPrep Source Bundle</title>
<style>body{max-width:1000px;margin:auto;padding:20px;font:15px/1.5 system-ui;background:#f4f7f0;color:#243128}pre{overflow:auto;padding:12px;background:#fff;border:1px solid #ccd8cb;border-radius:8px;font:12px/1.45 ui-monospace,monospace}summary{cursor:pointer;padding:6px 0;font-weight:700}.note{padding:10px;background:#e7eee4;border-left:4px solid #568465}</style></head><body>
<header><h1>MealPrep Source Bundle</h1>
<p><strong>Generated:</strong> ${new Date().toISOString().slice(0, 10)}<br><strong>Text files:</strong> ${text.length}<br><strong>Binary assets:</strong> ${binary.length}</p>
<p class="note">Upload this single file when requesting future changes. Every section keeps the original relative path. The bundle excludes itself to avoid recursive embedding.</p>
<button type="button" id="expand">Expand all files</button> <button type="button" id="collapse">Collapse all files</button></header>
<section><h2>Release instructions</h2><ol>
<li>Treat the path in each section heading as authoritative and keep the folder structure.</li>
<li>Keep binary assets at the paths listed below unless replacement images are supplied.</li>
<li>Run <code>node --test</code> and keep it passing. Add a key to both languages in <code>js/i18n.js</code> for any new text.</li>
<li>Add any new JavaScript, CSS or doc file to <code>ASSETS</code> in <code>service-worker.js</code>. No cache name or version string needs changing.</li>
<li>Record version numbers only in <code>README.md</code>.</li>
<li>Regenerate this bundle last with <code>node tools/build-source-bundle.mjs</code>.</li></ol></section>
<section><h2>Binary asset inventory</h2><ul>${inventory}</ul></section>
<section><h2>Embedded text source</h2>
${sections}</section>
<script>document.getElementById('expand').onclick=()=>document.querySelectorAll('details').forEach(d=>d.open=true);document.getElementById('collapse').onclick=()=>document.querySelectorAll('details').forEach(d=>d.open=false);</script>
</body></html>`;

writeFileSync(join(root, OUT), html);
console.log(`Wrote ${OUT}: ${text.length} text files, ${binary.length} binary assets.`);
