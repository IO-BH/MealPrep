/*
 * Builds docs/MealPrep_Editor.html: one offline page for editing a MealPrep backup on a laptop.
 *
 * It inlines js/logic.js and js/i18n.js (export keywords removed) with tools/editor/editor-core.js
 * and tools/editor/editor.js into one module script, so the editor runs the same rules as the app.
 * The build fails if an import statement is left in the inlined code, if the page would make a
 * network request, or if the inlined script does not parse.
 *
 * Run from the project folder:  node tools/build-editor.mjs
 * The output is excluded from the source bundle (tools/build-source-bundle.mjs).
 */
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const OUT = 'docs/MealPrep_Editor.html';
const SOURCES = ['js/logic.js', 'js/i18n.js', 'tools/editor/editor-core.js', 'tools/editor/editor.js'];
const PLACEHOLDER = '/*__EDITOR_SCRIPT__*/';

/** The inlined module code: import lines removed, export keywords removed, one section per file. */
export function buildEditorCode() {
  return SOURCES.map((f) => {
    let src = readFileSync(join(root, f), 'utf8');
    src = src.replace(/^import\s[\s\S]*?from\s+['"][^'"]+['"];?[ \t]*$/gm, '');
    src = src.replace(/^export (?=(const|let|function|class|async)\b)/gm, '');
    return `// ---- ${f}\n${src.trim()}\n`;
  }).join('\n');
}

/** The complete page. Throws when a rule of the editor is broken. */
export function buildEditorHtml() {
  const code = buildEditorCode();
  if (/^\s*import\s/m.test(code)) throw new Error('build-editor: an import statement is left in the inlined code');
  if (/<\/script/i.test(code)) throw new Error('build-editor: the inlined code would close the script tag');
  const template = readFileSync(join(root, 'tools/editor/editor.html'), 'utf8');
  if (!template.includes(PLACEHOLDER)) throw new Error('build-editor: placeholder missing from editor.html');
  const html = template.replace(PLACEHOLDER, () => code);
  for (const bad of [/https?:\/\//i, /href=/i, /src=/i, /<link\b/i, /@import/i]) {
    if (bad.test(html)) throw new Error(`build-editor: the page would load something from outside (${bad})`);
  }
  return html;
}

/** Checks that the inlined module parses, using Node's own parser on a temporary copy. */
export function checkModuleSyntax(code) {
  const dir = mkdtempSync(join(tmpdir(), 'mealprep-editor-'));
  const file = join(dir, 'editor-check.mjs');
  try {
    writeFileSync(file, code);
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const html = buildEditorHtml();
  checkModuleSyntax(buildEditorCode());
  writeFileSync(join(root, OUT), html);
  console.log(`Wrote ${OUT}: ${html.length} characters.`);
}
