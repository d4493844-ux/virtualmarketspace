import fs from 'node:fs';
const cf = 'src/styles/floor.css';
let c = fs.readFileSync(cf, 'utf8');
if (!c.includes('vms-basket-fit')) {
  c += `
/* vms-basket-fit: grid children may shrink, so long titles cannot widen the page */
.mf-root { overflow-x: hidden; max-width: 100vw; }
.mf-main-m { min-width: 0; max-width: 100vw; overflow-x: hidden; box-sizing: border-box; }
.mf-card { min-width: 0; }
.mf-row { min-width: 0; }
.mf-step { flex-shrink: 0; }
`;
  fs.writeFileSync(cf, c);
}
console.log('Basket fit applied.');
