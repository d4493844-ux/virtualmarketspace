// One design across the whole app: dark, amber accent, Space Grotesk.
// Idempotent. Run from the repo root: node scripts/unify-theme.mjs
import fs from 'node:fs';
import path from 'node:path';

const AMBER = '#f5a524';
const AMBER_DARK = '#d98a0b';
const INK = '#1a1203';

// Files that already use the Market Floor design and must not be rewritten
const SKIP = [
  'src/components/floor/', 'src/components/BottomNav.tsx', 'src/pages/HomePage.tsx', 'src/pages/NearbyPage.tsx',
  'src/pages/BasketPage.tsx', 'src/pages/AuthPage.tsx', 'src/components/RoleChoice.tsx', 'src/pages/TagProductPage.tsx', 'src/pages/AdminDeliveryZonesPage.tsx', 'src/styles/floor.css',
];

function walk(dir, out = []) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) { if (f.name !== 'node_modules') walk(p, out); }
    else if (/\.(tsx|ts|css)$/.test(f.name) && !/\.(bak|broken)/.test(f.name)) out.push(p);
  }
  return out;
}

const hex = [
  // blues and purples become the one accent
  ['#3b82f6', AMBER], ['#2563eb', AMBER], ['#60a5fa', AMBER], ['#93c5fd', AMBER], ['#1d4ed8', AMBER_DARK], ['#1e40af', AMBER_DARK],
  ['#8b5cf6', AMBER], ['#6366f1', AMBER], ['#a855f7', AMBER], ['#ec4899', AMBER], ['#6d28d9', AMBER_DARK], ['#4f46e5', AMBER_DARK],
  ['#f59e0b', AMBER], ['#d97706', AMBER_DARK],
  // greens become the Floor teal
  ['#10b981', '#2dd4bf'], ['#22c55e', '#2dd4bf'], ['#059669', '#14b8a6'], ['#34d399', '#2dd4bf'],
  // pale tinted backgrounds and their dark text colours
  ['#fee2e2', 'rgba(239,68,68,0.14)'], ['#d1fae5', 'rgba(45,212,191,0.14)'], ['#fef3c7', 'rgba(245,165,36,0.14)'],
  ['#dbeafe', 'rgba(245,165,36,0.14)'], ['#eff6ff', 'rgba(245,165,36,0.12)'], ['#ede9fe', 'rgba(245,165,36,0.14)'],
  ['#b91c1c', '#f87171'], ['#991b1b', '#f87171'], ['#065f46', '#2dd4bf'], ['#92400e', AMBER], ['#1e3a8a', AMBER],
];
const rgba = [
  [/rgba\(\s*59\s*,\s*130\s*,\s*246\s*,/g, 'rgba(245,165,36,'],
  [/rgba\(\s*37\s*,\s*99\s*,\s*235\s*,/g, 'rgba(245,165,36,'],
  [/rgba\(\s*139\s*,\s*92\s*,\s*246\s*,/g, 'rgba(245,165,36,'],
  [/rgba\(\s*16\s*,\s*185\s*,\s*129\s*,/g, 'rgba(45,212,191,'],
  [/rgba\(\s*34\s*,\s*197\s*,\s*94\s*,/g, 'rgba(45,212,191,'],
];

let changed = 0;
const files = [...walk('src'), ...(fs.existsSync('index.html') ? ['index.html'] : []), ...(fs.existsSync('public/manifest.json') ? ['public/manifest.json'] : [])];

for (const file of files) {
  const rel = file.replace(/\\/g, '/');
  if (SKIP.some((s) => rel.startsWith(s) || rel === s)) continue;
  let s = fs.readFileSync(file, 'utf8');
  const before = s;
  const isCode = /\.(tsx|ts)$/.test(file);
  const isCss = rel.endsWith('.css');

  for (const [a, b] of hex) s = s.split(a).join(b).split(a.toUpperCase()).join(b);
  for (const [re, b] of rgba) s = s.replace(re, b);

  if (isCode) {
    // tailwind classes
    s = s.replace(/\b(bg|text|border|from|to|via|ring|fill|stroke|shadow|outline|divide|accent)-(blue|indigo|violet|purple|pink)-(\d{2,3})\b/g, '$1-amber-$3');
    s = s.replace(/\b(bg|text|border|from|to|via|ring)-(green|emerald)-(\d{2,3})\b/g, '$1-teal-$3');
    // white text on amber buttons in class strings
    s = s.replace(/className=(["'`])([^"'`]*)\1/g, (m, q, cls) => {
      if (/\b(bg-amber-[3-7]00|from-amber-[3-7]00)\b/.test(cls) && /\btext-white\b/.test(cls)) return `className=${q}${cls.replace(/\btext-white\b/g, 'text-neutral-900')}${q}`;
      return m;
    });
    // hard-coded light-theme neutrals in inline styles -> theme variables
    s = s.replace(/(\bcolor:\s*)(['"])#0f172a\2/g, "$1'var(--text-primary)'");
    s = s.replace(/(\bcolor:\s*)(['"])(#64748b|#475569)\2/g, "$1'var(--text-secondary)'");
    s = s.replace(/(\bcolor:\s*)(['"])(#374151|#1e293b)\2/g, "$1'var(--text-primary)'");
    s = s.replace(/((?:background|backgroundColor):\s*)(['"])(white|#fff|#ffffff)\2/g, "$1'var(--bg-secondary)'");
    s = s.replace(/((?:background|backgroundColor):\s*)(['"])(#f1f5f9|#f8fafc|#f8f9fb|#eef0f5)\2/g, "$1'var(--bg-tertiary)'");
    s = s.replace(/(border[A-Za-z]*:\s*['"][^'"]*?)(#e2e8f0|#e5e7eb|#cbd5e1)/g, '$1rgba(255,255,255,0.10)');
    // primary buttons / active tabs that used the inverted text colour as their fill -> amber
    s = s.replace(/((?:background|backgroundColor):\s*)(['"])var\(--text-primary\)\2/g, `$1'${AMBER}'`);
    // dark ink on amber surfaces (style objects)
    s = s.replace(/\{[^{}]{0,900}\}/g, (obj) => {
      if (/(background|backgroundColor)\s*:\s*[^,}]*(#f5a524|#d98a0b)/.test(obj) && /\bcolor\s*:\s*['"](white|#fff|#ffffff)['"]/.test(obj)) {
        return obj.replace(/(\bcolor\s*:\s*)(['"])(white|#fff|#ffffff)\2/, `$1'${INK}'`);
      }
      return obj;
    });
  }

  if (rel.endsWith('manifest.json')) s = s.replace(/"theme_color"\s*:\s*"[^"]*"/, '"theme_color": "#090909"').replace(/"background_color"\s*:\s*"[^"]*"/, '"background_color": "#090909"');
  if (rel === 'index.html') {
    s = s.replace(/<meta name="theme-color" content="[^"]*"\s*\/?>/, '<meta name="theme-color" content="#090909" />');
    if (!s.includes('family=Space+Grotesk')) {
      s = s.replace('</head>', '    <link rel="preconnect" href="https://fonts.googleapis.com" />\n    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />\n    <link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&display=swap" rel="stylesheet" />\n  </head>');
    }
  }
  if (isCss && rel === 'src/index.css') s = applyCssOverride(s);

  if (s !== before) { fs.writeFileSync(file, s); changed++; }
}

function applyCssOverride(css) {
  const block = `/* VMS-UNIFIED-THEME:START (managed by scripts/unify-theme.mjs) */
:root, .light, .dark {
  --font-sans: 'Space Grotesk', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  --brand: ${AMBER};
  --brand-dark: ${AMBER_DARK};
  --brand-light: rgba(245,165,36,0.12);
  --success: #2dd4bf;
  --warning: ${AMBER};
  --purple: ${AMBER};
  --bg-primary: #090909;
  --bg-secondary: #131313;
  --bg-tertiary: #1a1a1a;
  --bg-glass: rgba(19,19,19,0.78);
  --bg-glass-heavy: rgba(19,19,19,0.95);
  --text-primary: #f5f5f4;
  --text-secondary: #a1a1aa;
  --text-tertiary: #71717a;
  --border-color: rgba(255,255,255,0.08);
  --border-strong: rgba(255,255,255,0.16);
  --accent: ${AMBER};
  --card-shadow: 0 1px 2px rgba(0,0,0,0.4);
  --card-shadow-hover: 0 6px 24px rgba(0,0,0,0.45);
  --nav-bg: rgba(19,19,19,0.94);
  --header-bg: rgba(9,9,9,0.92);
  --input-bg: #1a1a1a;
  color-scheme: dark;
}
body { font-family: var(--font-sans); background-color: var(--bg-primary); color: var(--text-primary); }
.btn-primary { background: ${AMBER}; color: ${INK}; box-shadow: none; }
.btn-primary:hover { box-shadow: 0 6px 20px rgba(245,165,36,0.35); }
.input-field:focus { box-shadow: 0 0 0 3px rgba(245,165,36,0.18); }
.gradient-blue, .gradient-purple, .gradient-orange { background: ${AMBER}; }
.gradient-green { background: #14b8a6; }
/* dark ink on every amber surface, so nothing is white-on-amber */
.btn-primary *, .gradient-blue, .gradient-blue *, .gradient-purple, .gradient-purple *, .gradient-orange, .gradient-orange *,
[style*="background: linear-gradient"][style*="rgb(245, 165, 36)"], [style*="background: linear-gradient"][style*="rgb(245, 165, 36)"] *,
[style*="background-color: rgb(245, 165, 36)"], [style*="background-color: rgb(245, 165, 36)"] *,
[style*="background: rgb(245, 165, 36)"], [style*="background: rgb(245, 165, 36)"] * { color: ${INK} !important; }
[style*="background: linear-gradient"][style*="rgb(245, 165, 36)"] svg, [style*="background-color: rgb(245, 165, 36)"] svg,
[style*="background: rgb(245, 165, 36)"] svg, .btn-primary svg { stroke: ${INK} !important; }
.bg-white, .bg-gray-50, .bg-gray-100 { background-color: var(--bg-secondary) !important; }
.bg-gray-200, .bg-gray-300 { background-color: var(--bg-tertiary) !important; }
.text-gray-700, .text-gray-800, .text-gray-900 { color: var(--text-primary) !important; }
::selection { background: rgba(245,165,36,0.35); }
/* VMS-UNIFIED-THEME:END */`;
  const re = /\/\* VMS-UNIFIED-THEME:START[\s\S]*?VMS-UNIFIED-THEME:END \*\//;
  return re.test(css) ? css.replace(re, block) : css.trimEnd() + '\n\n' + block + '\n';
}

console.log(`Theme unified. ${changed} file(s) updated.`);
