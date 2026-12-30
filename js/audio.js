// Звук: готовые записи, запасной голос устройства, запись себя.
const blobs = new Map(); let el = null, token = 0;
async function url(src) { if (/^(data|blob):/.test(src)) return src; if (!blobs.has(src)) { const r = await fetch(src); if (!r.ok) throw 0; blobs.set(src, URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: 'audio/mpeg' }))); } return blobs.get(src); }
export function stop() { token++; if (el) { el.pause(); el = null; } if ('speechSynthesis' in window) speechSynthesis.cancel(); }
const playUrl = (u, rate, my) => new Promise((res, rej) => { if (my !== token) return res(); const a = el = new Audio(u); a.playbackRate = rate; a.preservesPitch = true; a.onended = res; a.onpause = () => res(); a.onerror = rej; a.play().catch(rej); });
const speak = (text, rate) => new Promise((res, rej) => { if (!('speechSynthesis' in window)) return rej(); const u = new SpeechSynthesisUtterance(text); u.lang = 'en-US'; u.rate = rate; u.onend = res; u.onerror = rej; speechSynthesis.speak(u); });
/** list: [{src?, text?, blob?}]; onItem(i) сообщает, что звучит. Возвращает false, если звука нет */
export async function play(list, rate = 1, onItem = () => { }) {
  stop(); const my = token;
  try { for (let i = 0; i < list.length; i++) { if (my !== token) return true; const x = list[i]; onItem(i); if (x.blob) await playUrl(URL.createObjectURL(x.blob), 1, my); else if (x.src) await playUrl(await url(x.src), rate, my); else await speak(x.text, rate); if (my === token && i < list.length - 1) await new Promise(r => setTimeout(r, 350)); } return true; }
  catch { return my !== token; } finally { if (my === token) onItem(-1); }
}
let rec = null;
export async function startRec() { stop(); const st = await navigator.mediaDevices.getUserMedia({ audio: true }); const m = new MediaRecorder(st), ch = []; m.ondataavailable = e => ch.push(e.data); const done = new Promise(r => m.onstop = () => { st.getTracks().forEach(t => t.stop()); r(new Blob(ch, { type: m.mimeType })); }); m.start(); rec = { m, done }; }
export const recording = () => !!rec;
export async function stopRec() { if (!rec) return null; const r = rec; rec = null; r.m.stop(); return r.done; }
