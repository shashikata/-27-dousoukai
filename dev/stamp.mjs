// 公開前に実行: js/css の参照に ?v=<バージョン> を付けて、古いキャッシュと新しいファイルが混ざらないようにする
// 使い方: npm run stamp
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
const v = Date.now().toString(36);
const files = [...readdirSync('.').filter((f) => f.endsWith('.html')), ...readdirSync('js').filter((f) => f.endsWith('.js')).map((f) => `js/${f}`)];
const re = /((?:\.\/|js\/|css\/)(?!vendor)[\w-]+\.(?:js|css))(?:\?v=\w+)?(?=['"])/g;
for (const f of files) {
  const s = readFileSync(f, 'utf8'); const t = s.replace(re, `$1?v=${v}`);
  if (t !== s) { writeFileSync(f, t); console.log('stamped', f); }
}
writeFileSync('version.json', JSON.stringify({ v }) + '\n'); // 開いている画面が新しい版に気づくため
console.log('version', v);
