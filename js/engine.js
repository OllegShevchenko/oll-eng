// Проверка ответов. Без интерфейса и без сети: этот файл можно запускать в Node.
export const norm = s => String(s ?? '').toLowerCase().replace(/[’‘`´]/g, "'").replace(/[.!?,;:"«»]/g, ' ').replace(/\s+/g, ' ').trim();
const toks = s => { const n = norm(s); return n ? n.split(' ') : []; };

// Расстояние с перестановкой соседних букв
export function dist(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
const near = (a, b) => a === b || (Math.min(a.length, b.length) >= 3 && dist(a, b) <= (b.length >= 8 ? 2 : 1));

export const isThird = who => who && ['he', 'she', 'it'].includes(who.type);

// Сравнить один глагол. want — нужная форма, base — начальная.
export function checkVerb(got, base, info, third) {
  const s = info?.s || base + 's', want = third ? s : base;
  if (got === want) return { r: 'ok' };
  if (got === (third ? base : s)) return { r: 'bad', kind: third ? 'missing_s' : 'extra_s' };
  if (got === info?.ing) return { r: 'bad', kind: 'ing' };
  if (got === info?.past) return { r: 'bad', kind: 'past' };
  if (got === base + 'es' || got === base + "'s") return { r: 'bad', kind: 'ending' };
  // Опечатка возможна только в основе: окончание должно совпасть полностью
  const hasS = got.endsWith('s'), stem = hasS ? got.slice(0, -1) : got;
  if (dist(stem, base) <= 1 && base.length >= 3) {
    if (third && !hasS) return { r: 'bad', kind: 'missing_s' };
    if (!third && hasS) return { r: 'bad', kind: 'extra_s' };
    const swapEnd = [...stem].sort().join('') === [...base].sort().join('');
    if (stem.at(-1) === base.at(-1) || swapEnd) return { r: 'typo' };
    return { r: 'bad', kind: 'ending' };
  }
  if (info?.ing && near(got, info.ing) && got.endsWith('ing')) return { r: 'bad', kind: 'ing' };
  if (info?.past && near(got, info.past) && got.endsWith('ed')) return { r: 'bad', kind: 'past' };
  return { r: 'bad', kind: 'other' };
}

const BE = ['am', 'is', 'are', "'s", "'m", "'re"];
const RANK = { ok: 5, typo: 4, words: 3, bad: 2 };

function against(input, answer, task, verbs) {
  let g = toks(input).flatMap(t => /^(i|he|she|it|we|they|you)'(s|m|re)$/.test(t) ? t.split("'").map((x, i) => i ? "'" + x : x) : [t]);
  const w = toks(answer), base = task.verb;
  if (g.join(' ') === w.join(' ')) return { r: 'ok' };
  if (!base) return g.length === w.length && w.every((t, i) => near(g[i], t)) ? { r: 'typo' } : { r: 'words' };
  const bases = [base, ...(task.altVerbs || [])];
  const vi = w.findIndex(t => bases.some(b => t === b || t === (verbs[b]?.s || b + 's')));
  const b = bases.find(x => w[vi] === x || w[vi] === (verbs[x]?.s || x + 's')) || base;
  const info = verbs[b], third = w[vi] !== b;
  if (vi < 0) return { r: 'words' };
  // Найти глагол ученика: слово, больше всего похожее на любую форму
  const forms = [b, info?.s || b + 's', info?.ing, info?.past, b + 'es'].filter(Boolean);
  let gi = -1, best = 9;
  g.forEach((t, i) => { const m = Math.min(...forms.map(f => dist(t, f))) + Math.abs(i - vi) * .1; if (m < best) { best = m; gi = i; } });
  if (best > 2.2 || (best >= 1 && g[gi].length < 3)) return { r: 'bad', kind: 'other' };
  if (gi > 0 && BE.includes(g[gi - 1]) && !BE.includes(w[vi - 1])) return { r: 'bad', kind: g[gi].endsWith('ing') ? 'be_ing' : 'be_base' };
  if (gi > 0 && ['do', 'does', 'did', 'will', 'can'].includes(g[gi - 1]) && g[gi - 1] !== w[vi - 1]) return { r: 'bad', kind: 'aux' };
  const v = checkVerb(g[gi], b, info, third);
  const rg = g.filter((_, i) => i !== gi), rw = w.filter((_, i) => i !== vi);
  // В замене сначала смотрим, поменялся ли тот, кто действует
  if (['transform', 'correct'].includes(task.type)) {
    const head = toks(task.who.text);
    if (!head.every(t => rg.some(x => x === t || (near(x, t) && x.endsWith('s') === t.endsWith('s'))))) return { r: 'bad', kind: 'subject' };
  }
  if (v.r === 'bad') return v;
  if (rg.join(' ') === rw.join(' ')) return v;
  if (rg.length === rw.length && rw.every((t, i) => near(rg[i], t))) return { r: 'typo' };
  return { r: 'words' };
}

/** Итог: r = ok | typo | words | bad | empty; kind — вид ошибки */
export function check(task, value, verbs = {}) {
  if (value === null || value === undefined || norm(value) === '') return { r: 'empty' };
  if (task.options) {
    const all = [...task.answers, ...(task.accept || [])];
    if (all.some(a => norm(a) === norm(value))) return { r: 'ok' };
    if (task.verb && task.type === 'choice') return { r: 'bad', kind: isThird(task.who) ? 'missing_s' : 'extra_s' };
    return { r: 'bad', kind: task.type === 'choice' ? 'pronoun' : task.type === 'text' ? 'reading' : 'listening' };
  }
  if (task.type === 'correct') {
    if (value === '=') return task.hasError ? { r: 'bad', kind: 'missed_error' } : { r: 'ok' };
    if (norm(value) === norm(task.text)) return { r: 'same' };
    if (!task.hasError) return { r: 'bad', kind: 'false_error' };
  }
  let list = [...task.answers, ...(task.accept || [])];
  if (task.type === 'input' && task.full && toks(value).length > toks(task.answers[0]).length && (toks(value).length > 2 || toks(task.text).length <= 2)) list = [task.full, ...list];
  return list.map(a => against(value, a, task, verbs)).sort((a, b) => RANK[b.r] - RANK[a.r])[0];
}

// Побуквенное сравнение (наибольшая общая подпоследовательность)
export function diff(a, b) {
  a = String(a).trim(); b = String(b).trim();
  const eq = (x, y) => x.toLowerCase() === y.toLowerCase(), n = a.length, m = b.length;
  const L = Array.from({ length: n + 1 }, () => Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = eq(a[i], b[j]) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const A = [], B = []; let i = 0, j = 0;
  const put = (o, c, d) => { const l = o.at(-1); if (l && l.d === d) l.t += c; else o.push({ t: c, d }); };
  while (i < n || j < m) {
    if (i < n && j < m && eq(a[i], b[j])) { put(A, a[i++], false); put(B, b[j++], false); }
    else if (j >= m || (i < n && L[i + 1][j] >= L[i][j + 1])) put(A, a[i++], true);
    else put(B, b[j++], true);
  }
  return { a: A, b: B };
}

const WHO = { he: 'это он один', she: 'это она одна', it: 'это один предмет, место или животное', they: 'это несколько', we: 'это мы', you: 'это ты или вы', i: 'это я сам' };
export const whoRu = w => WHO[w?.type] || '';
const say = w => `«${w.text[0].toUpperCase() + w.text.slice(1)}»: ${whoRu(w)}.`;

/** Намёк после первого промаха. Верный ответ здесь не называется. */
export function nudge(task, kind) {
  const w = task.who;
  switch (kind) {
    case 'missing_s': return `${say(w)} Какое окончание нужно добавить к глаголу?`;
    case 'extra_s': return `${say(w)} Нужно ли здесь окончание -s?`;
    case 'ing': return 'Форма с -ing говорит о том, что происходит прямо сейчас. Здесь речь о привычке, ей нужна простая форма.';
    case 'be_ing': return 'Так говорят о том, что происходит прямо сейчас. Здесь речь о привычке: убери is, am или are и окончание -ing.';
    case 'be_base': return 'Слова am, is, are здесь лишние. В такой фразе действие называет один глагол.';
    case 'aux': return 'Лишнее вспомогательное слово. В простой утвердительной фразе достаточно одного глагола.';
    case 'past': return 'Это форма прошлого. Здесь речь о том, что бывает обычно.';
    case 'ending': return 'Посмотри на самый конец глагола: окончание здесь другое.';
    case 'subject': return `Проверь начало фразы: действовать должен «${w.text}».`;
    case 'missed_error': return 'Посмотри ещё раз на пару: кто действует и какой у глагола конец.';
    case 'false_error': return `${say(w)} Проверь, подходит ли к этому глагол, который уже стоит во фразе.`;
    case 'pronoun': return task.hint || 'Один или несколько? Человек или вещь?';
    case 'listening': return task.type === 'audio' ? 'Послушай ещё раз и обрати внимание на конец слов.' : 'Послушай ещё раз нужную реплику.';
    case 'reading': return 'Перечитай текст: ответ в нём есть.';
    case 'words': return 'Форма глагола верная, но другие слова не совпали с образцом. Проверь слова и их порядок.';
    default: return 'Проверь, тот ли это глагол и та ли у него форма.';
  }
}
export const KINDS = { missing_s: 'пропущена -s (she work)', extra_s: 'лишняя -s (they works)', ing: 'форма с -ing', be_ing: 'is + -ing вместо простой формы', be_base: 'лишнее is или are', aux: 'лишнее do, does, will', past: 'прошедшая форма', ending: 'окончание', subject: 'не заменил, кто действует', missed_error: 'не заметил ошибку', false_error: 'исправил верную фразу', pronoun: 'чем заменить: he, she, it, we, they', listening: 'слух', reading: 'чтение', words: 'другие слова', other: 'другой глагол или форма' };

/** Три ступени подсказки */
export function hint(task, level) {
  if (level === 1) return task.hint || (task.verb ? `Сначала найди, кто действует: ${task.who ? `«${task.who.text}»` : 'первое слово фразы'}. Чем это можно заменить: I, you, we, they или he, she, it?` : task.type === 'free' ? 'Начни с того, кто действует: I или имя. Потом глагол. Потом где, когда или что.' : 'Прочитай задание ещё раз по частям.');
  if (level === 2) return task.type === 'translate' ? `Действие здесь: ${task.verb}. Начни с того, кто действует.` : task.ru;
  return task.full || task.sample || task.answers[0];
}

/** Мягкая проверка собственной фразы */
const SPECIAL = { have: 'has', go: 'goes', do: 'does', watch: 'watches', teach: 'teaches', study: 'studies', wash: 'washes', fix: 'fixes', finish: 'finishes', try: 'tries', fly: 'flies', carry: 'carries', haves: 'has', gos: 'goes', dos: 'does', watchs: 'watches', teachs: 'teaches', studys: 'studies', washs: 'washes', finishs: 'finishes', trys: 'tries', flys: 'flies', carrys: 'carries' };
export function checkOwn(text, who, verbs = {}) {
  const t = toks(text), notes = [];
  if (!t.length) return { notes, third: null };
  const third = who === 'one' ? true : who ? false : null;
  // Только первый глагол: дальше может идти другое лицо, и судить о нём программа не берётся
  for (const w of t.slice(1)) {
    if (SPECIAL[w] && third === true) { notes.push({ k: 'special', t: `Готовая форма: ${SPECIAL[w]}. Особый случай, разберём позже.` }); break; }
    if (Object.values(SPECIAL).includes(w)) { notes.push({ k: 'special', t: third === false ? `${w} подходит только для него или неё. Особый случай, разберём позже.` : `${w} это готовая форма для него или неё. Особый случай, разберём позже.` }); break; }
    const b = Object.keys(verbs).find(b => b === w || verbs[b].s === w);
    if (b) {
      if (third === true && w === b) notes.push({ k: 'warn', t: `Ты пишешь про него или неё. Посмотри на конец слова ${w}.` });
      if (third === false && w !== b) notes.push({ k: 'warn', t: `Ты пишешь не про одного другого человека. Нужна ли -s в слове ${w}?` });
      break;
    }
  }
  return { notes, third };
}
