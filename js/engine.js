// Motor determinista (números fiables y testeables). La IA generativa (Edge Function) solo interpreta
// texto libre y redacta consejos; NUNCA decide cargas ni calorías por sí sola.
const avg = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
export const r25 = x => Math.round(x / 2.5) * 2.5;
const REPS = [8, 12];

/* ---------- Nutrición ---------- */
/** Proteína por objetivo (g/kg): en déficit más alta para conservar músculo; en mantenimiento/volumen 1.6-2.2 basta (se usa 1.8). */
const PROT_GKG = { cut: 2.2, maint: 1.8, bulk: 1.8 };
/** Peso de referencia para proteína y grasa: con IMC > 27 se usa el peso ajustado (peso a IMC 25 + 40 % del exceso),
 *  así no se pide proteína para la grasa corporal (p. ej. 120 kg y 1,75 m → 92 kg de referencia, no 120). */
export function refKg(kg, h) {
  if (!(kg > 0) || !(h > 120)) return kg;
  const m2 = (h / 100) ** 2, lean = 25 * m2;
  return kg / m2 > 27 ? Math.round(lean + 0.4 * (kg - lean)) : kg;
}
/** Macros desde las kcal. Sin goal se conserva la fórmula histórica (2 g/kg proteína, 0.8 g/kg grasa).
 *  Con goal: proteína por objetivo sobre el peso de referencia y grasa ≥ 0.8 g/kg y ≥ 25 % de las kcal (hormonal y saciedad). */
export const macros = (kcal, kg, { goal, h } = {}) => {
  const ref = refKg(kg, h), p = Math.round((PROT_GKG[goal] ?? 2) * ref), f = Math.round(goal ? Math.max(0.8 * ref, 0.25 * kcal / 9) : 0.8 * kg);
  return { kcal: Math.round(kcal), p, f, c: Math.max(0, Math.round((kcal - 4 * p - 9 * f) / 4)) };
};
/** Actividad fuera del gimnasio (NEAT) → base del factor. */
export const ACTIVITY = { sedentario: 1.25, ligero: 1.35, activo: 1.5 };
/** Factor de actividad: base por el día a día + 0.05 por cada día de entrenamiento semanal (3 d sentado ≈ 1.40; 5 d activo ≈ 1.75).
 *  Sin datos devuelve el 1.55 histórico. */
export function activity({ days, act } = {}) {
  if (!(+days > 0) && !ACTIVITY[act]) return 1.55;
  return Math.round(((ACTIVITY[act] ?? 1.3) + 0.05 * Math.max(0, Math.min(7, +days || 3))) * 1000) / 1000;
}
/** Volumen limpio: el superávit baja con la experiencia (el principiante gana músculo más rápido).
 *  Iraki et al. 2019 (culturistas en volumen): +10-20 % sobre mantenimiento para ganar 0.25-0.5 % del peso por semana; el avanzado, más conservador. */
const BULK = { principiante: 1.15, intermedio: 1.1, avanzado: 1.05 };
/** Desglose del gasto: BMR (Mifflin-St Jeor), factor, TDEE y kcal objetivo. En definición nunca baja del BMR ni de 1200/1500 kcal. */
export function energy({ kg, h, age, sex, goal = 'maint', days, act, level }) {
  const bmr = 10 * kg + 6.25 * h - 5 * age + (sex === 'm' ? 5 : -161), factor = activity({ days, act }), tdee = bmr * factor;
  const gf = goal === 'cut' ? 0.8 : goal === 'bulk' ? (BULK[level] ?? 1.1) : 1, raw = tdee * gf;
  const kcal = goal === 'cut' ? Math.max(raw, bmr, sex === 'f' ? 1200 : 1500) : raw;
  return { bmr: Math.round(bmr), factor, tdee: Math.round(tdee), gf, kcal: Math.round(kcal), floored: kcal > raw };
}
export function initial(o) { return macros(energy(o).kcal, o.kg, { goal: o.goal, h: o.h }); }
/** Mantiene proteína/grasa y reparte la variación de kcal del día en carbohidratos. */
export const scale = (t, kcal) => ({ ...t, kcal, c: Math.max(0, Math.round((kcal - 4 * t.p - 9 * t.f) / 4)) });
/* ---------- v36: TDEE adaptativo (como MacroFactor + Carbon) ----------
 * 1) Tendencia: promedio móvil de los últimos 7 pesajes (quita el ruido de agua, sodio y digestión) y su cambio en los últimos 14 días.
 * 2) Se compara con el ritmo esperado del objetivo. Si lleva 10-14 días estancado (o va demasiado rápido) propone ±100-150 kcal.
 * 3) Puerta de adherencia (Carbon): si registraste la comida y te pasaste de tu meta, NO baja las calorías: el problema es cumplir la meta actual.
 * 4) Gasto real estimado (MacroFactor): comida registrada media − cambio de peso × 7700 kcal/kg. Solo informa: el ajuste sigue topado a ±150.
 * Nunca aplica nada: devuelve una propuesta que el usuario confirma. */
/** Ritmo esperado por semana como fracción del peso: definición −0.6 %, mantenimiento 0, volumen +0.25 %. */
export const GOAL_RATE = { cut: -0.006, maint: 0, bulk: 0.0025 };
const dnum = iso => Date.parse(iso + 'T12:00:00Z') / 864e5;
/** Tendencia del peso. ws = [{d, kg}]. Excluye pesajes ≤3 días tras una fiesta (agua/sodio).
 *  Devuelve { now (promedio móvil actual), rate (kg/semana), days (días de la ventana), n, stale (días desde el último pesaje) } o null. */
export function weightTrend(ws = [], { raveDates = [], n = 7, span = 14, today } = {}) {
  const rv = raveDates.map(dnum);
  const ok = ws.filter(w => w && w.kg > 0 && /^\d{4}-\d{2}-\d{2}$/.test(w.d) && !rv.some(r => { const x = dnum(w.d) - r; return x >= 0 && x <= 3; }))
    .sort((a, b) => a.d.localeCompare(b.d));
  if (ok.length < 3) return null;
  const ma = ok.map((w, i) => ({ d: w.d, x: dnum(w.d), kg: avg(ok.slice(Math.max(0, i - n + 1), i + 1).map(z => z.kg)) }));
  const last = ma.at(-1), win = ma.filter(p => last.x - p.x <= span), first = win[0], days = Math.round(last.x - first.x);
  return { now: Math.round(last.kg * 10) / 10, rate: days >= 3 ? (last.kg - first.kg) / days * 7 : null, days, n: win.length,
    stale: today ? Math.round(dnum(today) - last.x) : 0, from: first.d, to: last.d };
}
/** Adherencia de la ventana: log = [{d, k, b}] días con comida registrada (k = kcal comidas, b = meta de ese día). */
export function adherence(log = [], days = 14) {
  const L = log.filter(x => x && x.k > 0 && x.b > 0), n = L.length;
  if (!n) return { logged: 0, share: 0, avgK: 0, over: 0, onTarget: 0 };
  const avgK = avg(L.map(x => x.k)), avgB = avg(L.map(x => x.b));
  return { logged: n, share: Math.min(1, n / Math.max(1, days + 1)), avgK: Math.round(avgK), over: Math.round(avgK - avgB),
    onTarget: L.filter(x => Math.abs(x.k - x.b) <= 0.1 * x.b).length };
}
/** Decide si hay que ajustar las calorías. status: nodata | stale | wait | ok | stalled | fast | drift | adherence | floor.
 *  Si status es stalled/fast/drift, kcal = nueva meta propuesta (delta ±100-150). */
export function adaptiveTdee({ weights = [], goal = 'maint', kcal = 0, raveDates = [], today, log = [], lastChange = '', floor = 1500, minDays = 10, maxDays = 14 } = {}) {
  const t = weightTrend(weights, { raveDates, span: maxDays, today }), base = { delta: 0, kcal, trend: t, goal };
  if (!t || t.rate == null || t.days < minDays) return { ...base, status: 'nodata', note: `Necesito ${minDays}-${maxDays} días de pesajes (2-3 por semana, en ayunas) para saber si vas al ritmo.` };
  if (t.stale > 4) return { ...base, status: 'stale', note: `Tu último pesaje fue hace ${t.stale} días: pésate mañana en ayunas para revisar tu ritmo.` };
  if (lastChange && today && dnum(today) - dnum(lastChange) < minDays) return { ...base, status: 'wait', note: `Último ajuste el ${lastChange}: espero ${minDays} días para ver su efecto en la báscula.` };
  const kg = t.now, gr = (GOAL_RATE[goal] ?? 0) * kg, rate = t.rate, pct = x => `${x > 0 ? '+' : ''}${(x / kg * 100).toFixed(2)} %`;
  const ad = adherence(log, t.days), tracked = ad.share >= 0.6, est = tracked ? Math.round(ad.avgK - rate * 1100) : null;
  let status = 'ok';
  if (goal === 'cut') status = rate > -0.0015 * kg ? 'stalled' : rate < -0.011 * kg ? 'fast' : 'ok';
  else if (goal === 'bulk') status = rate < 0.0008 * kg ? 'stalled' : rate > 0.006 * kg ? 'fast' : 'ok';
  else status = Math.abs(rate) > 0.0025 * kg ? 'drift' : 'ok';
  const info = { ...base, rate, goalRate: gr, est, adherence: ad, tracked, days: t.days };
  const rtxt = `Tendencia ${rate >= 0 ? '+' : ''}${rate.toFixed(2)} kg/sem (${pct(rate)}) en ${t.days} días · objetivo ${gr >= 0 ? '+' : ''}${gr.toFixed(2)} kg/sem`;
  if (status === 'ok') return { ...info, status, note: `${rtxt}: vas al ritmo. Sin cambios.` };
  const wantDown = (goal === 'cut' && status === 'stalled') || (goal === 'bulk' && status === 'fast') || (status === 'drift' && rate > 0);
  // Carbon: no se bajan calorías si registraste y comiste por encima de tu meta (≥ 8 %): primero cumple la meta actual.
  if (wantDown && tracked && ad.over > 0.08 * kcal) return { ...info, status: 'adherence', note: `${rtxt}. Comiste de media ${ad.over} kcal/día por encima de tu meta: no bajo las calorías, primero cumple tu meta actual (${kcal} kcal).` };
  const mag = Math.max(100, Math.min(150, Math.round(Math.abs(gr - rate) * 1100 / 10) * 10)), delta = wantDown ? -mag : mag, next = wantDown ? Math.max(Math.min(floor, kcal), kcal + delta) : kcal + delta;
  if (next === kcal) return { ...info, status: 'floor', note: `${rtxt}. Ya estás en tu mínimo seguro (${floor} kcal): en vez de comer menos, suma 2.000-3.000 pasos al día o 2 sesiones de cardio suave.` };
  const why = status === 'stalled' ? (goal === 'cut' ? 'llevas ≥10 días estancado en definición' : 'llevas ≥10 días sin subir en volumen') : status === 'fast' ? (goal === 'cut' ? 'bajas demasiado rápido (riesgo de perder músculo)' : 'subes demasiado rápido (más grasa que músculo)') : 'tu peso se está moviendo en mantenimiento';
  return { ...info, status, delta: next - kcal, kcal: next, note: `${rtxt}: ${why}. Propongo ${next - kcal > 0 ? '+' : ''}${next - kcal} kcal/día (${kcal} → ${next}).${est ? ` Gasto real estimado con tus registros: ~${est} kcal/día.` : ' Registra tu comida para afinar el cálculo con tu gasto real.'}` };
}
/* ---------- v36: pausa de dieta (diet break) ----------
 * MATADOR (Byrne et al. 2018): alternar bloques de déficit con 2 semanas en mantenimiento hizo perder más grasa y con menos
 * adaptación metabólica que el déficit continuo. Práctica habitual en culturismo natural: 1 semana en mantenimiento cada 6-8 semanas.
 * Solo en definición: opcional desde la semana 4, recomendada desde la 6, nunca en las 2 últimas (mejor terminar la fase).
 * La fase se alarga lo que dure la pausa (no se pierden semanas de déficit). Devuelve la propuesta: no aplica nada. */
const dayIso = x => new Date(x * 864e5).toISOString().slice(0, 10);
export function dietBreak({ goal, start, until, today, kcal, tdee, taken = null, days = 7 } = {}) {
  if (goal !== 'cut' || !start || !until || !today || !(kcal > 0) || !(tdee > 0)) return { status: 'na' };
  const t = dnum(today), week = Math.floor((t - dnum(start)) / 7) + 1, weeks = Math.round((dnum(until) - dnum(start) + 1) / 7), left = Math.ceil((dnum(until) - t + 1) / 7);
  if (taken?.from) return { status: t <= dnum(taken.to) ? 'active' : 'done', week, weeks, ...taken };
  const to = Math.round(tdee / 10) * 10, delta = to - kcal;
  if (delta < 100) return { status: 'na', week, weeks };
  const base = { week, weeks, kcal: to, delta, days, from: today, to: dayIso(t + days - 1), until: dayIso(dnum(until) + days) };
  if (left <= 2) return { status: 'late', ...base };
  if (week < 4) return { status: 'early', ...base };
  return { status: week >= 6 ? 'due' : 'optional', ...base };
}
/** Exceso del día → recorte repartido en 3 días, máx. 200 kcal/día (protege el déficit/superávit sin castigar). */
export const carry = over => { const out = []; let left = Math.min(over, 600); for (let i = 0; i < 3; i++) { const x = Math.min(200, left); out.push(x); left -= x; } return out; };
/** Fiesta: +500 kcal ese día, −150 kcal los 3 siguientes. */
export const raveComp = () => [{ off: 0, k: 500 }, { off: 1, k: -150 }, { off: 2, k: -150 }, { off: 3, k: -150 }];

/* ---------- Entrenamiento ---------- */
/** Rango de reps «6-10» → [6, 10] (por defecto 8-12). */
export const repRange = rng => { const m = /(\d+)\s*-\s*(\d+)/.exec(String(rng || '')); return m && +m[1] > 0 && +m[2] >= +m[1] ? [+m[1], +m[2]] : REPS; };
/** Autorregulación (doble progresión): usa RIR + check-in de falla anatómica de la sesión previa. prev = series de esa sesión.
 *  reps = rango del ejercicio en TU rutina (fuerza 3-6, hipertrofia 8-12…): se sube carga al llegar al techo del rango. */
export function regulate(prev, week, weeks, reps = REPS) {
  if (week >= weeks) return { action: 'descarga', w: prev.length ? r25(Math.max(...prev.map(s => s.w)) * 0.9) : null, note: 'Semana final del mesociclo: −10 % carga y mitad de series.' };
  if (!prev.length) return { action: 'mantener', w: null, note: `Sin datos previos: carga de tanteo a RIR 2 (rango ${reps[0]}-${reps[1]} reps).` };
  const w = Math.max(...prev.map(s => s.w)), top = prev.filter(s => s.w === w);
  const rir = avg(top.map(s => s.rir)), r = avg(top.map(s => s.r));
  if (top.filter(s => s.fail !== 'Músculo objetivo').length / top.length >= 0.5)
    return { action: 'mantener', w, note: 'Falló por antebrazo/aire, no por el músculo: no subas. Usa straps/agarre o revisa respiración y posición.' };
  if (rir <= 1 && r < reps[0]) return { action: 'descarga', w: r25(w * 0.95), note: `Reps bajo tu rango (${reps[0]}-${reps[1]}) con RIR≤1: fatiga acumulada, baja 5 %.` };
  if (r >= reps[1]) return rir >= 2 ? { action: 'subir', w: r25(w * 1.05), note: `Techo del rango (${reps[1]} reps) con reserva: +5 %.` } : { action: 'subir', w: r25(w * 1.025), note: `Techo del rango (${reps[1]} reps) al límite: +2.5 %.` };
  return { action: 'mantener', w, note: rir >= 3 ? 'Mucha reserva: mismo peso, busca +1-2 reps.' : 'Mismo peso, busca +1 rep por serie.' };
}
/** Modo Diablo: −20 % sobre la última serie efectiva (falló en músculo objetivo); en cascada. */
export function dropLoad(sets) {
  const eff = [...sets].reverse().find(s => s.fail === 'Músculo objetivo') || sets[sets.length - 1];
  return eff ? r25(eff.w * 0.8) : null;
}
export const isPR = (hist = [], w, r) => hist.length > 0 && w * (1 + r / 30) > Math.max(...hist.map(s => s.w * (1 + s.r / 30)));

/** Modo local (sin IA): interpreta "arroz y pollo 650 kcal 45p 70c 15g". null si no hay números. */
export function parseMeal(text) {
  const re = /(\d+(?:[.,]\d+)?)\s*(kcal|cal|p|c|g)\b/gi, map = { kcal: 'k', cal: 'k', p: 'p', c: 'c', g: 'f' }, t = { k: 0, p: 0, c: 0, f: 0 };
  for (const m of String(text).matchAll(re)) t[map[m[2].toLowerCase()]] += parseFloat(m[1].replace(',', '.'));
  if (!t.k) t.k = 4 * t.p + 4 * t.c + 9 * t.f;
  if (!t.k) return null;
  const name = String(text).replace(re, '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Comida';
  return { items: [{ name, k: Math.round(t.k), p: Math.round(t.p), c: Math.round(t.c), f: Math.round(t.f) }], confidence: 1, note: 'Macros manuales.' };
}

/* ---------- v24: récord cercano, fatiga, descarga, reporte semanal, progreso de bloque ---------- */
/** Mensaje de récord: e1RM (Epley, igual que isPR) de la carga w×r vs. el mejor histórico (sin calentamientos ni drops). */
export function prHint(hist = [], w, r = 8) {
  const h = hist.filter(s => s.t !== 'w' && s.t !== 'drop');
  if (!h.length || !(w > 0) || !(r > 0)) return null;
  const e1 = s => s.w * (1 + s.r / 30), b = h.reduce((m, s) => (e1(s) > e1(m) ? s : m)), p = e1({ w, r }) / e1(b);
  if (p > 1) return { kind: 'break', pct: p, text: `🔥 Tu récord es ${b.w} kg × ${b.r}. ¡Hoy puedes romperlo!` };
  if (p >= 0.92) return { kind: 'near', pct: p, text: `💪 Tu récord es ${b.w} kg × ${b.r}, ¡estás cerca!` };
  return null;
}
/** Fatiga: en ≥minEx ejercicios, las 2 últimas sesiones (≤14 d, sin contar hoy) con RIR 0 en la serie top y menos reps con el MISMO peso. */
export function fatigue(logs, { minEx = 2, today = new Date().toISOString().slice(0, 10) } = {}) {
  const ids = [];
  for (const [id, rows] of Object.entries(logs)) {
    const work = rows.filter(s => s.t !== 'w' && s.t !== 'drop' && s.d < today);
    const days = [...new Set(work.map(s => s.d))].sort().slice(-2);
    if (days.length < 2 || (Date.parse(today) - Date.parse(days[0])) / 864e5 > 14) continue;
    const [a, b] = days.map(d => { const x = work.filter(s => s.d === d), w = Math.max(...x.map(s => s.w)), t = x.filter(s => s.w === w); return { w, rir: avg(t.map(s => s.rir)), r: avg(t.map(s => s.r)) }; });
    if (a.rir <= 0.5 && b.rir <= 0.5 && a.w === b.w && b.r < a.r) ids.push(id);
  }
  return { flag: ids.length >= minEx, ids };
}
/** Descarga activa: −15 % sobre la carga máxima de la sesión previa (mitad de series, RIR 3-4). */
export const deload = prev => ({ action: 'descarga', w: prev.length ? r25(Math.max(...prev.map(s => s.w)) * 0.85) : null, note: 'Descarga activa: −15 % de carga, mitad de series y RIR 3-4. Técnica limpia, sin fallo.' });
/** Reporte semanal: tonelaje, series, PRs, días entrenados y días en meta (±10 % del presupuesto, mismo criterio que el XP). */
export function weekReport({ logs, hist, budget, days }) {
  const rows = Object.values(logs).flat().filter(x => days.includes(x.d));
  return {
    ton: Math.round(rows.reduce((a, x) => a + x.w * x.r, 0)), sets: rows.length, prs: rows.filter(x => x.pr).length,
    trainDays: new Set(rows.map(x => x.d)).size, logged: days.filter(d => hist[d]?.n > 0).length,
    onTarget: days.filter(d => hist[d]?.n > 0 && budget(d) && hist[d].k >= 0.9 * budget(d) && hist[d].k <= 1.1 * budget(d)).length,
  };
}
/* ---------- v35: volumen semanal por músculo y periodización del bloque ---------- */
/** Series duras semanales objetivo por músculo. Base por nivel (dosis-respuesta: ≥10 series/semana en intermedios, más en avanzados)
 *  × tamaño y trabajo indirecto del músculo (bíceps, tríceps y glúteo ya trabajan en los compuestos) × objetivo (en déficit se recupera peor). */
const VOL_LEVEL = { principiante: 9, intermedio: 13, avanzado: 16 };
const VOL_MUSCLE = { pecho: 1, espalda: 1.1, hombros: 1, biceps: 0.75, triceps: 0.7, core: 0.6, cuads: 1, isquios: 0.8, gluteos: 0.7, gemelos: 0.8 };
const VOL_GOAL = { 'definición': 0.85, fuerza: 0.8, mantenimiento: 0.75, 'consolidación': 0.85, 'dieta inversa': 0.85 };
/** v36: pri = músculo rezagado marcado como prioridad → +20 % de series semanales (como las prioridades de Alpha Progression). */
export const PRIORITY_BONUS = 1.2;
export const volumeAim = (k, level = 'intermedio', goal = 'hipertrofia', pri = false) => Math.max(4, Math.round((VOL_LEVEL[level] ?? 13) * (VOL_MUSCLE[k] ?? 1) * (VOL_GOAL[goal] ?? 1) * (pri ? PRIORITY_BONUS : 1)));
/** Reparte `total` series de un músculo entre n ejercicios (el principal recibe más), cada uno entre min y max. */
export function splitSets(total, n, min = 2, max = 4) {
  if (!(n > 0)) return [];
  const out = Array(n).fill(min); let left = Math.round(total) - min * n;
  for (let i = 0; left > 0 && out.some(x => x < max); i = (i + 1) % n) if (out[i] < max) { out[i]++; left--; }
  return out;
}
/** RIR objetivo por semana del bloque (como RP / Alpha Progression): empieza con reserva, se acerca al fallo y la última semana es descarga. */
export function rirPlan(weeks, level = 'intermedio') {
  const W = Math.max(2, Math.round(weeks) || 8), acc = W - 1, lo = level === 'avanzado' ? 0 : level === 'principiante' ? 2 : 1, hi = 3;
  return Array.from({ length: W }, (_, i) => (i === W - 1 ? 'descarga' : Math.round(hi - (hi - lo) * (acc > 1 ? i / (acc - 1) : 0))));
}
/** «S1-2: RIR 3 · S3-5: RIR 2 · S8: descarga» */
export function rirText(plan) {
  const out = []; let s = 0;
  for (let i = 1; i <= plan.length; i++) if (i === plan.length || plan[i] !== plan[s]) { const w = s + 1 === i ? `S${i}` : `S${s + 1}-${i}`; out.push(`${w}: ${plan[s] === 'descarga' ? 'descarga' : 'RIR ' + plan[s]}`); s = i; }
  return out.join(' · ');
}
/* ---------- v36: sesión «cero excusas» ---------- */
/** Check rápido antes de entrenar (como JuggernautAI / RP): sueño y cómo llegan los músculos de hoy. 0 = bien · 1 = regular · 2 = mal.
 *  Recuperación justa → +1 RIR. Recuperación baja → −1 serie en los accesorios y +1 RIR. Solo afecta a ESE día. */
export function readiness({ sleep = 0, sore = 0 } = {}) {
  const s = (+sleep || 0) + (+sore || 0);
  if (s >= 3) return { level: 'malo', score: s, cutAcc: 1, rirPlus: 1, note: 'Recuperación baja: hoy −1 serie en los accesorios y +1 RIR en todo. Calidad antes que cantidad; mañana vuelves al plan.' };
  if (s === 2) return { level: 'bajo', score: s, cutAcc: 0, rirPlus: 1, note: 'Recuperación justa: mismas series, pero deja 1 repetición más en reserva (RIR +1) en cada serie.' };
  return { level: 'ok', score: s, cutAcc: 0, rirPlus: 0, note: 'Listo para entrenar: plan completo.' };
}
/** +1 RIR ≈ 1 rep menos ≈ −2.5 % de carga: aplica el ajuste del check al consejo de carga del día. */
export const easeAdvice = (adv, rirPlus = 0) => !rirPlus || !adv ? adv : { ...adv, w: adv.w ? r25(adv.w * 0.975) : adv.w, note: `${adv.note} · Hoy RIR +1 por recuperación (≈ −2.5 % de carga).` };
/** Doble progresión y estancamiento. rows = series del ejercicio. Compara las últimas sesiones (sin calentamientos ni drops, antes de hoy):
 *  progresar = más peso, o el mismo peso con más reps. Si las 2 últimas no superaron la mejor marca previa, propone una salida concreta:
 *  micro-carga (+1.25 kg en barra/máquina/polea), subir el rango de reps (mancuernas), más reps/lastre (peso corporal),
 *  bajar 10 % si las reps cayeron por debajo del rango, o rotar de variante si ya van 3+ sesiones. */
export function plateau(rows = [], { rng = '', eq = '', uni = false, bw = false, today = '' } = {}) {
  const work = rows.filter(s => s && s.t !== 'w' && s.t !== 'drop' && (!today || s.d < today)), days = [...new Set(work.map(s => s.d))].sort().slice(-5);
  if (days.length < 3) return null;
  const perf = days.map(d => { const x = work.filter(s => s.d === d), w = Math.max(...x.map(s => s.w)), top = x.filter(s => s.w === w); return { d, w, r: Math.max(...top.map(s => s.r)), tot: top.reduce((a, s) => a + s.r, 0) }; });
  let best = perf[0], stall = 0;
  for (const p of perf.slice(1)) { if (p.w > best.w || (p.w === best.w && (p.r > best.r || p.tot > best.tot))) { best = p; stall = 0; } else stall++; }
  if (stall < 2) return null;
  const [lo, hi] = repRange(rng), last = perf.at(-1), base = { stall, last: { w: last.w, r: last.r } };
  if (bw || !(last.w > 0)) return { ...base, kind: 'reps', w: null, note: `🧱 ${stall} sesiones sin progresar: suma 1-2 reps por serie, baja en 3 s o añade lastre ligero.` };
  if (stall >= 3) return { ...base, kind: 'rotate', w: last.w, note: `🧱 ${stall} sesiones estancado: rota a una variante del mismo movimiento (estímulo nuevo) y vuelve a este en el próximo bloque.` };
  if (last.r < lo) return { ...base, kind: 'reset', w: r25(last.w * 0.9), note: `🧱 2 sesiones sin subir y por debajo de ${lo} reps: baja 10 % (${r25(last.w * 0.9)} kg) y reconstruye dentro del rango ${lo}-${hi}.` };
  if (!uni && eq !== 'mancuerna') { const w = Math.round((last.w + 1.25) * 100) / 100;
    return { ...base, kind: 'micro', w, note: `🧱 2 sesiones sin subir: micro-carga +1.25 kg (${last.w} → ${w} kg) con las mismas reps. Usa discos pequeños o el pin intermedio.` }; }
  return { ...base, kind: 'range', w: last.w, note: `🧱 2 sesiones sin subir: mismo peso y amplía el rango a ${lo + 2}-${hi + 2} reps; al llegar a ${hi + 2} en todas las series, sube al siguiente par.` };
}

/** Progreso de un bloque (planLock/dietLock {start, until}): día, semana, días restantes y %. */
export function planProgress(lock, today) {
  if (!lock?.start || !lock?.until) return null;
  const d = iso => Date.parse(iso + 'T12:00:00'), total = Math.round((d(lock.until) - d(lock.start)) / 864e5) + 1, day = Math.round((d(today) - d(lock.start)) / 864e5) + 1, n = Math.max(1, Math.min(total, day));
  return { day: n, totalDays: total, week: Math.ceil(n / 7), weeks: Math.ceil(total / 7), left: total - n, pct: Math.round(n / total * 100), done: day > total };
}

/* ---------- v36: cumplimiento semanal ----------
   Lo que mueve la aguja (y lo que miden Carbon/MacroFactor): entrenar lo planeado, comer en tu meta y pesarte.
   Entreno 45 % · comida 40 % · pesajes 15 %. days = [{d, plan, trained, logged, k, p, tk, tp, check, today}]:
   - comida OK = registrada y dentro de ±10 % de kcal con ≥ 90 % de la proteína, o sin registro pero el check-in de la noche dice «en meta»;
   - HOY solo cuenta si ya es positivo (no te castiga a media tarde). */
export const COMPLIANCE_W = { train: 0.45, food: 0.40, weigh: 0.15 };
export function foodOk(d) {
  if (d.logged && d.tk > 0) return Math.abs(d.k - d.tk) <= 0.1 * d.tk && (!d.tp || d.p >= 0.9 * d.tp);
  return d.check === 'ok';
}
export function compliance({ days = [], weighs = 0, weighGoal = 3, train = null } = {}) {
  // train = {done, plan} opcional: sesiones hechas vs. esperadas en la ventana (para el calendario elástico, donde un día faltado no «desaparece»)
  const tPlan0 = days.filter(d => d.plan && (!d.today || d.trained)), tPlan = train ? { length: Math.max(0, train.plan) } : tPlan0, tDone = train ? Math.min(train.done, train.plan) : tPlan0.filter(d => d.trained).length;
  const fDays = days.filter(d => !d.today || foodOk(d)), fOk = fDays.filter(foodOk).length;
  const parts = { train: tPlan.length ? tDone / tPlan.length : null, food: fDays.length ? fOk / fDays.length : null, weigh: Math.min(1, (+weighs || 0) / Math.max(1, weighGoal)) };
  let sw = 0, sx = 0; for (const [k, w] of Object.entries(COMPLIANCE_W)) if (parts[k] != null) { sw += w; sx += w * parts[k]; }
  const score = sw ? Math.round(sx / sw * 100) : 0;
  const weak = Object.entries(parts).filter(([, v]) => v != null).sort((a, b) => a[1] * COMPLIANCE_W[a[0]] - b[1] * COMPLIANCE_W[b[0]] || a[1] - b[1])[0]?.[0];
  const TIP = { train: `Entrenaste ${tDone} de ${tPlan.length} sesiones: si te falta tiempo usa ⚡ Expreso 25 min antes que saltarte el día.`,
    food: `${fOk} de ${fDays.length} días en tu meta de comida: registra todo (o usa «Comí fuera / Salva el día») y apunta a ±10 % de kcal con la proteína completa.`,
    weigh: `${weighs} de ${weighGoal} pesajes: pésate en ayunas 3 veces por semana; sin pesajes no puedo ajustar tus calorías a tu ritmo real.` };
  const level = score >= 85 ? 'elite' : score >= 70 ? 'bien' : score >= 50 ? 'medio' : 'bajo';
  return { score, level, train: { done: tDone, plan: tPlan.length, pct: parts.train }, food: { ok: fOk, days: fDays.length, pct: parts.food }, weigh: { n: +weighs || 0, goal: weighGoal, pct: parts.weigh },
    tip: score >= 90 ? 'Semana de élite: así es como se cumplen los objetivos. Repite.' : TIP[weak] || '' };
}

/* ---------- v36: recordatorio de respaldo ----------
   Los datos viven solo en el teléfono (IndexedDB). Cada `every` días (21 por defecto, dentro de la ventana 15-30) sugiere exportar el JSON.
   last = fecha ISO del último respaldo; snooze = no avisar hasta esa fecha; since = primer uso (no molesta la primera semana). */
export function backupDue({ last = '', today = '', snooze = '', since = '', every = 21, hasData = true } = {}) {
  if (!today || !hasData || (snooze && today < snooze)) return null;
  const days = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
  if (!last) return since && days(since, today) >= 7 ? { days: null, never: true } : null;
  const d = days(last, today); return d >= every ? { days: d, never: false } : null;
}

