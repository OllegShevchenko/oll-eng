// Работа с пакетом уроков:
//   node tools/package.mjs check файл.json   проверить
//   node tools/package.mjs seal файл.json    закрыть ответы этапов kind "check" и "probe" и followup
import fs from 'fs'; import { loadPackage, sealObj } from '../js/package.js';
const [cmd, f] = process.argv.slice(2); if (!f || !['check', 'seal'].includes(cmd)) { console.log('Команды: check или seal, затем имя файла'); process.exit(1); }
let { pkg, errors } = loadPackage(fs.readFileSync(f, 'utf8')); if (errors.length) { errors.forEach(e => console.log(`Строка ${e.line}: ${e.m}`)); process.exit(1); }
if (cmd === 'seal') { const S = s => { if (s.sealed || !s.answers) return; const o = {}; for (const k of ['answers', 'why', 'full', 'hasError', 'audio', 'who']) if (k in s) { o[k] = s[k]; delete s[k]; } s.sealed = sealObj(o); }; pkg.lessons.forEach(l => { l.stages.filter(s => ['check', 'probe'].includes(s.kind)).forEach(s => s.steps.forEach(S)); l.followup?.steps.forEach(S); }); fs.writeFileSync(f, JSON.stringify(pkg, null, 1)); }
console.log('Пакет в порядке');
