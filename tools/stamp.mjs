// 公開前に実行: npm run stamp
// 中身から作った版番号を index.html のファイル名に付け、ブラウザに古いファイルを使わせない。
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
const root = new URL('../', import.meta.url), at = (p) => new URL(p, root);
export function stamp() {
  const h = createHash('sha256');
  for (const d of ['js', 'vendor', 'models', 'img', 'sounds']) for (const f of readdirSync(at(d + '/')).sort()) h.update(f).update(readFileSync(at(`${d}/${f}`)));
  h.update(readFileSync(at('style.css')));
  const v = h.digest('hex').slice(0, 8), mods = [...readdirSync(at('js/')).sort().map(f => `./js/${f}`), './vendor/three.min.js'];
  const map = `<script type="importmap">${JSON.stringify({ imports: Object.fromEntries(mods.map(m => [m, `${m}?v=${v}`])) })}</script>`;
  const old = readFileSync(at('index.html'), 'utf8');
  const html = old.replace(/\n<script type="importmap">.*?<\/script>/, '').replace('<html lang="ja"', '<html lang="ja" data-v=""').replace(/( data-v="[^"]*")+/, ` data-v="${v}"`)
    .replace(/((?:href|src)="(?:js|vendor|models|img)\/[^"?]+|href="style\.css)(?:\?v=\w+)?"/g, `$1?v=${v}"`)
    .replace('<link rel="modulepreload"', `${map}\n<link rel="modulepreload"`).replace(/([^\n])(<script type="importmap">)/, '$1\n$2');
  return { old, html };
}
if (process.argv[1]?.endsWith('stamp.mjs')) { const { old, html } = stamp(); writeFileSync(at('index.html'), html); console.log(old === html ? '変更なし' : '版番号を更新しました'); }
