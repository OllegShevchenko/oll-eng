// Чтение и проверка пакета уроков. Ошибки по-русски, с номером строки файла.
import { check, isThird } from './engine.js';
const KEY = [111, 108, 108, 45, 101, 110, 103]; // не защита, а завеса от случайного взгляда
const b64d = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export const unsealStr = s => JSON.parse(new TextDecoder().decode(b64d(s).map((c, i) => c ^ KEY[i % 7])));
export const sealObj = o => { const r = new TextEncoder().encode(JSON.stringify(o)).map((c, i) => c ^ KEY[i % 7]); let s = ''; r.forEach(c => s += String.fromCharCode(c)); return btoa(s); };
export const unseal = t => { if (!t.sealed) return t; const { sealed, ...rest } = t; return { ...rest, ...unsealStr(sealed), isSealed: true }; };

/** Разбор JSON с запоминанием строки каждого поля */
export function parseLines(src) {
  let i = 0; const lines = new Map(), at = () => src.slice(0, i).split('\n').length;
  const fail = m => { throw Object.assign(new Error(m), { line: at() }); };
  const ws = () => { while (/\s/.test(src[i] || '')) i++; };
  const str = () => { const st = i++; while (src[i] !== '"') { if (i >= src.length || src[i] === '\n') fail('не закрыта кавычка'); if (src[i] === '\\') i++; i++; } i++; try { return JSON.parse(src.slice(st, i)); } catch { fail('недопустимый знак внутри кавычек'); } };
  const val = p => {
    ws(); lines.set(p, at()); const c = src[i];
    if (c === '{') { const o = {}; i++; ws(); if (src[i] === '}') { i++; return o; }
      for (;;) { ws(); if (src[i] !== '"') fail('ожидалось имя поля в двойных кавычках'); const k = str(); ws(); if (src[i++] !== ':') fail(`после «${k}» нужно двоеточие`); Object.defineProperty(o, k, { value: val(p + '/' + k), enumerable: true, configurable: true, writable: true }); ws(); if (src[i] === ',') { i++; continue; } if (src[i] === '}') { i++; return o; } fail('не хватает запятой или закрывающей скобки }'); } }
    if (c === '[') { const a = []; i++; ws(); if (src[i] === ']') { i++; return a; }
      for (;;) { a.push(val(p + '/' + a.length)); ws(); if (src[i] === ',') { i++; continue; } if (src[i] === ']') { i++; return a; } fail('не хватает запятой или закрывающей скобки ]'); } }
    if (c === '"') return str();
    const m = /^(-?\d+(\.\d+)?([eE][+-]?\d+)?|true|false|null)/.exec(src.slice(i, i + 40)); if (!m) fail('непонятное значение'); i += m[0].length; return JSON.parse(m[0]);
  };
  const data = val(''); ws(); if (i < src.length) fail('лишний текст после конца данных');
  return { data, line: p => { while (p && !lines.has(p)) p = p.slice(0, p.lastIndexOf('/')); return lines.get(p) || 1; } };
}

export const TASKS = { choice: 'выбор ответа', input: 'ввод слова', transform: 'изменение фразы', correct: 'исправление ошибки', translate: 'перевод', audio: 'аудио с вопросом', text: 'текст с вопросом', dialog: 'микродиалог', free: 'свободный ответ с образцом' };
export const SCREENS = ['scene', 'explain', 'swap', 'talk'];
export const isTask = s => s.type in TASKS;
export const isScored = s => isTask(s) && s.type !== 'free' && !s.ungraded;
const words = s => (String(s).toLowerCase().replace(/[’`]/g, "'").match(/[a-z']+/g) || []);

export function validate(p, line = () => null) {
  const E = [], err = (path, m) => E.push({ line: line(path), m });
  const isO = x => x && typeof x === 'object' && !Array.isArray(x), S = x => typeof x === 'string' && x.trim() !== '';
  if (!isO(p)) return [{ line: 1, m: 'файл не похож на пакет уроков' }];
  if (p.format !== 'oll-eng-package') err('/format', 'это не пакет уроков: поле format должно быть "oll-eng-package"');
  if (p.formatVersion !== 1) err('/formatVersion', 'эта версия формата программе незнакома, нужна 1');
  for (const k of ['id', 'version', 'title']) if (!S(p[k])) err('/' + k, `у пакета нет поля ${k}`);
  if (S(p.id) && !/^[a-z0-9-]+$/.test(p.id)) err('/id', 'в id пакета можно только маленькие латинские буквы, цифры и дефис');
  if (p.verbs !== undefined && !isO(p.verbs)) err('/verbs', 'verbs должно быть набором глаголов в скобках { }');
  const verbs = isO(p.verbs) ? p.verbs : {};
  Object.entries(verbs).forEach(([k, v]) => { if (!isO(v) || !S(v.s) || !S(v.past) || !S(v.ing)) err('/verbs/' + k, `у глагола ${k} нужны формы s, past и ing`); });
  if (!Array.isArray(p.lessons) || !p.lessons.length) { err('/lessons', 'в пакете нет уроков'); return E; }
  const known = new Set((Array.isArray(p.knownWords) ? p.knownWords : []).flatMap(words)), ids = new Set();
  const add = w => words(w).forEach(x => known.add(x));
  const has = w => { if (known.has(w)) return true; const b = w.replace(/'s$/, ''); if (known.has(b) || known.has(b.replace(/s$/, '')) || known.has(b.replace(/es$/, '')) || known.has(b.replace(/ies$/, 'y'))) return true; return Object.entries(verbs).some(([k, v]) => known.has(k) && [v.s, v.ing, v.past].includes(b)); };
  p.lessons.forEach((l, li) => {
    const lp = `/lessons/${li}`;
    if (!isO(l)) return err(lp, 'урок должен быть в скобках { }');
    for (const k of ['id', 'version', 'title', 'goal']) if (!S(l[k])) err(lp + '/' + k, `у урока ${l.id || li + 1} нет поля ${k}`);
    if (ids.has('L' + l.id)) err(lp + '/id', `урок ${l.id} встречается дважды`); ids.add('L' + l.id);
    const at = new Map();
    (Array.isArray(l.words) ? l.words : []).forEach((w, i) => {
      if (!isO(w) || !S(w.en) || !S(w.ru)) return err(`${lp}/words/${i}`, 'у слова нужны en и перевод ru');
      if (w.from) (at.get(w.from) || at.set(w.from, []).get(w.from)).push(w.en); else add(w.en);
    });
    const seen = new Set();
    const step = (raw, sp) => {
      if (!isO(raw)) return err(sp, 'шаг должен быть в скобках { }');
      let s = raw; const closed = !!raw.sealed;
      if (closed) try { s = unseal(raw); } catch { return err(sp + '/sealed', `в задании ${raw.id || ''} не читается закрытая часть`); }
      const nm = `задание ${s.id || '(без id)'}`;
      if (!S(s.id)) err(sp, 'у шага нет id'); else if (seen.has(s.id)) err(sp + '/id', `id ${s.id} встречается дважды`); seen.add(s.id);
      if (at.has(s.id)) at.get(s.id).forEach(add);
      const f = k => sp + (closed && !(k in raw) ? '/sealed' : '/' + k);
      if (SCREENS.includes(s.type)) {
        if (!S(s.title)) err(sp, `экран ${s.id}: нет заголовка title`);
        const okPair = x => isO(x) && ['a', 'b'].every(k => isO(x[k]) && ['en', 'ru', 'who', 'verb'].every(q => S(x[k][q])));
        if (s.type === 'scene' && !okPair(s.pair)) err(f('pair'), `экран ${s.id}: в паре нужны a и b, у каждой en, ru, who и verb`);
        if (s.type === 'explain') { if (!Array.isArray(s.html) || !s.html.every(S)) err(f('html'), `экран ${s.id}: нет объяснения html (список абзацев)`); if (!Array.isArray(s.pairs) || !s.pairs.every(okPair)) err(f('pairs'), `экран ${s.id}: нужны пары примеров pairs`); if (s.more && !(Array.isArray(s.more) && s.more.every(okPair))) err(f('more'), `экран ${s.id}: пары в more заполнены не полностью`); if (s.confuse && !(isO(s.confuse) && Array.isArray(s.confuse.items) && s.confuse.items.every(x => Array.isArray(x) && x.length === 3))) err(f('confuse'), `экран ${s.id}: в confuse нужны строки из трёх частей`); }
        if (s.type === 'swap' && !(Array.isArray(s.items) && s.items.length && s.items.every(x => isO(x) && S(x.who) && S(x.en) && S(x.ru)))) err(f('items'), `экран ${s.id}: в items нужны who, en и ru`);
        if (s.type === 'talk' && !S(s.copy)) err(f('copy'), `экран ${s.id}: нет текста copy для ChatGPT`);
        return;
      }
      if (!(s.type in TASKS)) return err(sp + '/type', `${nm}: неизвестный вид «${s.type}». Есть: ${Object.keys(TASKS).join(', ')}`);
      if (!S(s.ru)) err(f('ru'), `${nm}: нет перевода ru`);
      if (!S(s.why)) err(f('why'), `${nm}: нет разбора why`);
      if (s.type === 'free') { if (!S(s.sample)) err(f('sample'), `${nm}: нет образца sample`); if (!S(s.task)) err(f('task'), `${nm}: нет текста task`); return; }
      if (!Array.isArray(s.answers) || !s.answers.length || !s.answers.every(S)) return err(f('answers'), `${nm}: нет верного ответа answers`);
      if (['choice', 'audio', 'text', 'dialog'].includes(s.type)) {
        if (!Array.isArray(s.options) || s.options.length < 2 || !s.options.every(S)) err(f('options'), `${nm}: нужно хотя бы два варианта options`);
        else if (!s.answers.every(a => s.options.includes(a))) err(f('answers'), `${nm}: верного ответа нет среди вариантов`);
      }
      if (['choice', 'input', 'transform', 'correct', 'translate', 'text'].includes(s.type) && !S(s.text)) err(f('text'), `${nm}: нет текста text`);
      if (['transform', 'text', 'dialog', 'audio'].includes(s.type) && !S(s.task)) err(f('task'), `${nm}: нет вопроса task`);
      if (s.type === 'input' && !String(s.text).includes('___')) err(f('text'), `${nm}: в тексте нет пропуска ___`);
      if (s.type === 'input' && !S(s.full)) err(f('full'), `${nm}: нет полной фразы full`);
      if (s.type === 'correct' && typeof s.hasError !== 'boolean') err(f('hasError'), `${nm}: нужно hasError true или false`);
      if (s.type === 'audio' && !S(s.full)) err(f('full'), `${nm}: нет текста записи full`);
      if (s.type === 'dialog' && !(Array.isArray(s.lines) && s.lines.length && s.lines.every(x => isO(x) && S(x.who) && S(x.en) && S(x.ru)))) err(f('lines'), `${nm}: в репликах lines нужны who, en и ru`);
      if (s.verb && !verbs[s.verb]) err(f('verb'), `${nm}: глагола ${s.verb} нет в списке verbs`);
      if (s.verb && !(isO(s.who) && S(s.who.text) && ['i', 'you', 'we', 'they', 'he', 'she', 'it'].includes(s.who.type))) err(f('who'), `${nm}: в who нужны text и type (i, you, we, they, he, she или it)`);
      else if (E.length === 0 && s.verb && s.type !== 'correct' && !s.answers.every(a => check(s, a, verbs).r === 'ok')) err(f('answers'), `${nm}: программа не принимает собственный верный ответ`);
      else if (E.length === 0 && s.verb && s.type !== 'audio') {
        const fit = a => [s.verb, ...(s.altVerbs || [])].some(b => words(a).includes(isThird(s.who) ? verbs[b]?.s : b));
        if (!s.answers.every(fit)) err(f('answers'), `${nm}: форма глагола в ответе не подходит к «${s.who.text}» (${s.who.type})`);
      }
      const ask = [...(['input', 'transform', 'correct', 'translate', 'choice'].includes(s.type) ? [s.type === 'translate' ? '' : s.text, ...s.answers] : s.type === 'dialog' ? s.lines.filter(isO).map(x => x.en) : [s.full || s.text])];
      const miss = [...new Set(ask.flatMap(words).filter(w => !has(w)))];
      if (miss.length) err(f('text'), closed ? `${nm}: есть слова (${miss.length}), которых ученик ещё не видел` : `${nm}: слово ${miss.join(', ')} спрашивают раньше, чем ввели`);
    };
    if (!Array.isArray(l.stages) || !l.stages.length) err(lp + '/stages', `в уроке ${l.id} нет этапов stages`);
    else l.stages.forEach((st, si) => { const p2 = `${lp}/stages/${si}`; if (!isO(st) || !S(st.id) || !S(st.name)) err(p2, 'у этапа нужны id и name'); if (!isO(st) || !Array.isArray(st.steps) || !st.steps.length) err(p2 + '/steps', 'в этапе нет заданий steps'); else st.steps.forEach((s, i) => step(s, `${p2}/steps/${i}`)); });
    if (l.spares !== undefined && !Array.isArray(l.spares)) err(lp + '/spares', 'spares должно быть списком заданий'); else (l.spares || []).forEach((s, i) => step(s, `${lp}/spares/${i}`));
    if (l.followup) { if (!Array.isArray(l.followup.steps)) err(lp + '/followup', 'в followup нет заданий steps'); else l.followup.steps.forEach((s, i) => step(s, `${lp}/followup/steps/${i}`)); }
  });
  return E;
}
export function loadPackage(text) {
  let r; try { r = parseLines(text.replace(/^\uFEFF/, '')); } catch (e) { return { errors: [{ line: e.line || 1, m: 'файл не читается: ' + (e.line ? e.message : 'он повреждён') }] }; }
  const errors = validate(r.data, r.line); return errors.length ? { errors } : { pkg: r.data, errors };
}
/** Подготовить пакет к работе: открыть закрытые задания, собрать указатель шагов */
export function prepare(pkg) {
  return { ...pkg, lessons: pkg.lessons.map(l => { const L = { ...l, stages: l.stages.map(s => ({ ...s, steps: s.steps.map(unseal) })), spares: (l.spares || []).map(unseal), followup: l.followup && { ...l.followup, steps: l.followup.steps.map(unseal) } }; L.index = new Map([...L.stages.flatMap(s => s.steps), ...L.spares, ...(L.followup?.steps || [])].map(s => [s.id, s])); return L; }) };
}
