// アプリに同梱するファイルを www/ にまとめる（Web 版は main の中身がそのまま公開されるので、これは使わない）
import { cpSync, rmSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url)), out = root + 'www/';
rmSync(out, { recursive: true, force: true }); mkdirSync(out);
for (const f of ['index.html', 'style.css', 'icon.png', 'js', 'vendor', 'models', 'img', 'sounds', 'fonts']) cpSync(root + f, out + f, { recursive: true });

// Google Play 用のビルドだけ、本番の広告を使う
const mode = process.env.ADMOB_MODE === 'production' ? 'production' : 'test';
const { version } = JSON.parse(readFileSync(root + 'package.json', 'utf8'));
const label = process.env.VERSION_CODE ? `v${process.env.VERSION_NAME || version} (build ${process.env.VERSION_CODE})` : `v${version} (dev)`;
writeFileSync(out + 'js/build-info.js', `// ビルド時に生成\nexport const AD_MODE = '${mode}';\nexport const APP_VERSION = '${label}';\n`);

// Web 版だけの行は、隠すのではなくファイルから取り除く
function strip(file, marker) {
  const lines = readFileSync(out + file, 'utf8').split('\n'), kept = lines.filter(l => !l.includes(marker));
  if (kept.length === lines.length) throw new Error(`${marker} が ${file} にありません`);
  writeFileSync(out + file, kept.join('\n'));
}
strip('js/main.js', '@web-only');      // 調整と確認用の window.tachiai
strip('index.html', 'property="og:');  // SNS に貼った時の見え方
strip('index.html', 'id="play"');      // Google Play へのリンク（アプリの中では出さない）
strip('index.html', 'class="pc"');     // パソコンの操作方法
console.log(`www/ を作りました（広告: ${mode}、版: ${label}）`);
