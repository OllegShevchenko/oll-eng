// Обновляет precache.js: список файлов для работы без сети и метку сборки. Запускать после любой правки: node tools/build.mjs
import fs from 'fs'; import path from 'path'; import crypto from 'crypto';
const root = path.resolve(import.meta.dirname, '..'), out = [], H = crypto.createHash('sha1');
const walk = d => fs.readdirSync(path.join(root, d)).sort().forEach(f => { const p = path.posix.join(d, f); if (fs.statSync(path.join(root, p)).isDirectory()) return walk(p); out.push(p); H.update(p).update(fs.readFileSync(path.join(root, p))); });
['css', 'js', 'data', 'audio', 'fonts', 'icons'].forEach(walk); ['index.html', 'manifest.webmanifest', 'sw.js'].forEach(f => H.update(fs.readFileSync(path.join(root, f))));
fs.writeFileSync(path.join(root, 'precache.js'), `self.BUILD=${JSON.stringify({ id: H.digest('hex').slice(0, 10), files: ['./', 'manifest.webmanifest', ...out] })};\n`); console.log('Файлов:', out.length + 2);
