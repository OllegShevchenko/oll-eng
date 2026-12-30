// Всё хранится только на этом устройстве: ответы в localStorage, записи голоса и пакеты в IndexedDB.
export const SCHEMA = 1, KEY = 'olleng.state', COPIES = 'olleng.copies';
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const guess = () => /Android/i.test(navigator.userAgent) ? 'Планшет' : /Windows/i.test(navigator.userAgent) ? 'Компьютер' : 'Устройство';
export const fresh = () => ({ schema: SCHEMA, device: guess(), createdAt: Date.now(), updatedAt: Date.now(), runs: [], flags: [], phrases: [], feedback: {}, diag: {}, startDate: null, backupAt: null, rate: 1 });
const ok = s => s && s.schema === SCHEMA && Array.isArray(s.runs) && s.runs.every(r => r && Array.isArray(r.queue) && r.ex && typeof r.pos === 'number' && r.lessonId && r.pkgId) && Array.isArray(s.flags) && Array.isArray(s.phrases) && typeof s.updatedAt === 'number';
export let state = fresh(), savedAt = null, saveError = false;
try { const s = JSON.parse(localStorage.getItem(KEY)); if (ok(s)) { state = { ...fresh(), ...s }; savedAt = s.updatedAt; } else if (s) localStorage.setItem(KEY + '.broken', JSON.stringify(s)); } catch { }
let tm = null; const subs = [];
export const onSave = f => subs.push(f);
export function flush() { clearTimeout(tm); tm = null; try { localStorage.setItem(KEY, JSON.stringify(state)); savedAt = state.updatedAt; saveError = false; } catch { saveError = true; } subs.forEach(f => f()); }
export function save(lazy) { state.updatedAt = Date.now(); if (lazy) { clearTimeout(tm); tm = setTimeout(flush, 250); } else flush(); }
export const copies = () => { try { return JSON.parse(localStorage.getItem(COPIES)) || []; } catch { return []; } };
const setCopies = c => localStorage.setItem(COPIES, JSON.stringify(c));
export function keepCopy(s, note) { setCopies([{ id: uid(), note, at: Date.now(), state: s }, ...copies()]); }
export const dropCopy = id => setCopies(copies().filter(c => c.id !== id));
export function replaceState(s, note) { flush(); if (state.runs.length || state.flags.length) keepCopy(state, note || 'Было до замены'); state = { ...fresh(), ...s }; try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { saveError = true; } savedAt = state.updatedAt; }
export const exportText = v => JSON.stringify({ format: 'oll-eng-progress', formatVersion: 1, appVersion: v, exportedAt: Date.now(), device: state.device, state }, null, 1);
export function readProgress(t) {
  let d; try { d = JSON.parse(t); } catch { return { error: 'Файл не читается. Ничего не изменено.' }; }
  if (d?.format !== 'oll-eng-progress') return { error: 'Это не копия прогресса Oll_ENG. Ничего не изменено.' };
  if (d.formatVersion !== 1 || !ok(d.state)) return { error: 'Копия повреждена или сделана другой версией. Ничего не изменено.' };
  return { d };
}
let dbp; const db = () => dbp ||= new Promise((res, rej) => { const r = indexedDB.open('olleng', 1); r.onupgradeneeded = () => { r.result.createObjectStore('recs'); r.result.createObjectStore('pkgs'); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const tx = async (st, m, f) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction(st, m), q = f(t.objectStore(st)); t.oncomplete = () => res(q.result); t.onerror = () => rej(t.error); }); };
export const put = (st, k, v) => tx(st, 'readwrite', s => s.put(v, k)), get = (st, k) => tx(st, 'readonly', s => s.get(k)), all = st => tx(st, 'readonly', s => s.getAll()), del = (st, k) => tx(st, 'readwrite', s => s.delete(k)), clear = st => tx(st, 'readwrite', s => s.clear());
addEventListener('pagehide', () => tm && flush()); document.addEventListener('visibilitychange', () => document.hidden && tm && flush());
