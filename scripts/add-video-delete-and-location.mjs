// Adds post deletion (detail page, own profile grid, feed) to the real repo. Safe to run twice.
import fs from 'node:fs';

function patch(file, steps) {
  if (!fs.existsSync(file)) { console.log('SKIP (not found): ' + file); return; }
  let s = fs.readFileSync(file, 'utf8');
  if (s.includes('ConfirmDeleteModal')) { console.log('already patched: ' + file); return; }
  for (const [name, fn] of steps) {
    const next = fn(s);
    if (next === s) { console.log('  could not apply "' + name + '" in ' + file); } else s = next;
  }
  fs.writeFileSync(file, s);
  console.log('patched: ' + file);
}

const addIcon = (s) => {
  const m = s.match(/import \{([^}]*)\} from 'lucide-react';/);
  if (!m || /\bTrash2\b/.test(m[1])) return s;
  return s.replace(m[0], `import {${m[1].replace(/\s+$/, '')}, Trash2 } from 'lucide-react';`);
};
const addImport = (rel) => (s) =>
  s.replace(/(import [^\n]*from '\.\.\/contexts\/AuthContext';)/, `$1\nimport ConfirmDeleteModal from '${rel}/components/ConfirmDeleteModal';`);

// 1. Post page: trash button in the header for the owner (or an admin)
patch('src/pages/VideoDetailPage.tsx', [
  ['icon', addIcon],
  ['import', addImport('..')],
  ['state', (s) => s.replace(/(const \[loading, setLoading\] = useState\(true\);)/, `$1\n  const [confirmDelete, setConfirmDelete] = useState(false);`)],
  ['button', (s) => s.replace(
    /(<h1 className="text-lg font-bold" style=\{\{ color: 'var\(--text-primary\)' \}\}>Post<\/h1>)/,
    `$1\n        {user && video && (user.id === video.user_id || (user as any).is_admin) && (\n          <button onClick={() => setConfirmDelete(true)} aria-label="Delete post" className="ml-auto w-10 h-10 rounded-full flex items-center justify-center" style={{ backgroundColor: 'rgba(239,68,68,0.12)' }}>\n            <Trash2 className="w-5 h-5" style={{ color: '#ef4444' }} />\n          </button>\n        )}`)],
  ['modal', (s) => s.replace(
    /(\n\s*)<div className="w-full aspect-\[9\/16\] bg-black">/,
    `$1{confirmDelete && <ConfirmDeleteModal videoId={video.id} onClose={() => setConfirmDelete(false)} onDeleted={() => navigate(-1)} />}$1<div className="w-full aspect-[9/16] bg-black">`)],
]);

// 2. Own profile: small trash button on each tile
patch('src/pages/ProfilePage.tsx', [
  ['icon', addIcon],
  ['import', addImport('..')],
  ['state', (s) => s.replace(/(const \[videos, setVideos\] = useState<[^\n]*\n)/, `$1  const [deleteId, setDeleteId] = useState<string | null>(null);\n`)],
  ['tile', (s) => s.replace(
    /(onClick=\{\(\) => navigate\(`\/video\/\$\{video\.id\}`\)\}\n\s*className="aspect-\[9\/16\] rounded-lg overflow-hidden cursor-pointer")/,
    `$1`).replace(
    /className="aspect-\[9\/16\] rounded-lg overflow-hidden cursor-pointer"/,
    `className="aspect-[9/16] rounded-lg overflow-hidden cursor-pointer relative"`)],
  ['tilebtn', (s) => s.replace(
    /(style=\{\{ backgroundColor: 'var\(--bg-secondary\)' \}\}\n(\s*)>\n)(\s*\{video\.thumbnail_url \? \()/,
    `$1$2  {isOwnProfile && (\n$2    <button onClick={(e) => { e.stopPropagation(); setDeleteId(video.id); }} aria-label="Delete post" style={{ position: 'absolute', top: 6, right: 6, zIndex: 2, width: 30, height: 30, borderRadius: 15, border: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>\n$2      <Trash2 size={15} color="#fff" />\n$2    </button>\n$2  )}\n$3`)],
  ['modal', (s) => s.replace(
    /(\n\s*)(\{isOwnProfile && <BottomNav)/,
    `$1{deleteId && <ConfirmDeleteModal videoId={deleteId} onClose={() => setDeleteId(null)} onDeleted={(id) => { setVideos((vs: any[]) => vs.filter((v) => v.id !== id)); setDeleteId(null); }} />}$1$2`)],
]);

// 3. Feed: trash button for your own posts
patch('src/components/VideoFeed.tsx', [
  ['icon', addIcon],
  ['import', addImport('..')],
  ['state', (s) => s.replace(/(const \[videos, setVideos\] = useState<[^\n]*\n)/, `$1  const [deleteId, setDeleteId] = useState<string | null>(null);\n`)],
  ['btn', (s) => s.replace(
    /(\n\s*)(\{video\.product_tags && video\.product_tags\.length > 0 && \()/,
    `$1{user && (user.id === video.user_id || (user as any).is_admin) && (\n              <button onClick={() => setDeleteId(video.id)} aria-label="Delete post" className="flex flex-col items-center gap-1">\n                <Trash2 className="w-8 h-8 text-white drop-shadow-lg" />\n              </button>\n            )}$1$2`)],
]);
// feed modal: render once at the end of the component's returned root
{
  const f = 'src/components/VideoFeed.tsx';
  if (fs.existsSync(f)) {
    let s = fs.readFileSync(f, 'utf8');
    if (s.includes('deleteId &&') === false && s.includes('ConfirmDeleteModal')) {
      // put the modal right before the comments panel or last closing tag of the return
      const idx = s.lastIndexOf('\n  );\n}');
      if (idx > -1) {
        const before = s.slice(0, idx);
        const lastClose = before.lastIndexOf('</div>');
        if (lastClose > -1) {
          s = s.slice(0, lastClose) + `  {deleteId && <ConfirmDeleteModal videoId={deleteId} onClose={() => setDeleteId(null)} onDeleted={(id) => { setVideos((vs: any[]) => vs.filter((v) => v.id !== id)); setDeleteId(null); }} />}\n    ` + s.slice(lastClose);
          fs.writeFileSync(f, s);
          console.log('feed modal added');
        }
      }
    }
  }
}
console.log('done');
