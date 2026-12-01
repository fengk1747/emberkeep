// Build a single-file version of Emberkeep: inlines game/index.html's CSS/DOM and
// bundles game/src/*.js (ES modules) into one inline <script> with a tiny
// module registry, so the game plays from one HTML file with no server.
// Usage: node standalone.cjs   -> writes dist/emberkeep-standalone.html

const { readFileSync, writeFileSync, mkdirSync } = require('node:fs');
const { join, dirname, resolve } = require('node:path');

const ROOT = resolve(__dirname);
const GAME = join(ROOT, 'game');
const SRC = join(GAME, 'src');

const IMPORT_RE = /import\s*\{([\s\S]*?)\}\s*from\s*['"](\.[^'"]+)['"]\s*;?/g;
const EXPORT_DECL_RE = /export\s+(function|const|let|class)\s+([A-Za-z_$][\w$]*)/g;

function moduleName(file) {
  return file.split('/').pop();
}

function parseModule(file) {
  const code = readFileSync(join(SRC, file), 'utf8');
  const deps = [];
  let m;
  IMPORT_RE.lastIndex = 0;
  while ((m = IMPORT_RE.exec(code)) !== null) {
    deps.push(m[2].replace('./', ''));
  }
  const exports = [];
  EXPORT_DECL_RE.lastIndex = 0;
  while ((m = EXPORT_DECL_RE.exec(code)) !== null) {
    exports.push(m[2]);
  }
  return { file, code, deps, exports };
}

// Topological order starting from main.js (dependencies first).
function topoSort(entry) {
  const seen = new Set();
  const order = [];
  const visit = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    const mod = parseModule(file);
    for (const dep of mod.deps) visit(dep);
    order.push(mod);
  };
  visit(entry);
  return order;
}

function bundleModule(mod) {
  let code = mod.code;
  // import { a, b } from './x.js'  ->  const { a, b } = __mods['x.js'];
  code = code.replace(IMPORT_RE, (_m, names, spec) => {
    const clean = names.replace(/\s+/g, ' ').trim();
    return `const {${clean}} = __mods['${spec.replace('./', '')}'];`;
  });
  // export function f / export const x  ->  function f / const x
  code = code.replace(/export\s+(function|const|let|class)\s+/g, '$1 ');
  const name = moduleName(mod.file);
  const exportList = mod.exports.map((n) => `${n}: ${n}`).join(', ');
  return `__mods['${name}'] = (function () {\n${code}\nreturn { ${exportList} };\n})();`;
}

function main() {
  const modules = topoSort('main.js');
  const bundled = modules.map(bundleModule).join('\n\n');
  const html = readFileSync(join(GAME, 'index.html'), 'utf8');
  const scriptTag = '<script type="module" src="./src/main.js"></script>';
  if (!html.includes(scriptTag)) {
    throw new Error('index.html no longer carries the expected module script tag');
  }
  const standalone = html.replace(
    scriptTag,
    `<script>\nconst __mods = {};\n${bundled}\n</script>`
  );
  const outDir = join(ROOT, 'dist');
  mkdirSync(outDir, { recursive: true });
  const outPath = join(outDir, 'emberkeep-standalone.html');
  writeFileSync(outPath, standalone, 'utf8');
  console.log(`wrote ${outPath} (${standalone.length} bytes, ${modules.length} modules)`);
}

main();
