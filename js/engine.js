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
/** Volumen limpio: el superávit baja con la experiencia (el principiante gana músculo más rápido). */
const BULK = { principiante: 1.1, intermedio: 1.07, avanzado: 1.05 };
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
/** Tendencia: promedio últimos 7 d vs 7 d previos. Excluye pesajes ≤3 días tras una fiesta (agua/sodio). */
export function trend(ws, raveDates = []) {
  const age = d => (Date.now() - new Date(d + 'T12:00:00')) / 864e5;
  const ok = ws.filter(w => !raveDates.some(r => { const x = (new Date(w.d) - new Date(r)) / 864e5; return x >= 0 && x <= 3; }));
  const a = ok.filter(w => age(w.d) < 7).map(w => w.kg), b = ok.filter(w => age(w.d) >= 7 && age(w.d) < 14).map(w => w.kg);
  return a.length >= 2 && b.length >= 2 ? { now: avg(a), rate: avg(a) - avg(b) } : null;
}
/** Auditoría semanal: compara ritmo real vs objetivo (déficit −0.6 %/sem, volumen +0.25 %/sem) y corrige ≤250 kcal/sem. */
export function audit({ weights, target, goal, raveDates, h }) {
  const t = trend(weights, raveDates);
  if (!t) return { target, note: 'Faltan pesajes: registra ≥2 por semana durante 2 semanas para auditar.' };
  const goalRate = { cut: -0.006, maint: 0, bulk: 0.0025 }[goal] * t.now, err = goalRate - t.rate;
  if (Math.abs(err) < 0.001 * t.now) return { target: macros(target.kcal, t.now, { goal, h }), note: `Ritmo ${t.rate.toFixed(2)} kg/sem: en objetivo. Sin cambios.` };
  const delta = Math.max(-250, Math.min(250, Math.round(err * 1100 / 10) * 10));
  return { target: macros(Math.max(1500, target.kcal + delta), t.now, { goal, h }),
    note: `Ritmo ${t.rate.toFixed(2)} kg/sem vs objetivo ${goalRate.toFixed(2)}. Ajuste ${delta > 0 ? '+' : ''}${delta} kcal/día la próxima semana.` };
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
export const volumeAim = (k, level = 'intermedio', goal = 'hipertrofia') => Math.max(4, Math.round((VOL_LEVEL[level] ?? 13) * (VOL_MUSCLE[k] ?? 1) * (VOL_GOAL[goal] ?? 1)));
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
/** Progreso de un bloque (planLock/dietLock {start, until}): día, semana, días restantes y %. */
export function planProgress(lock, today) {
  if (!lock?.start || !lock?.until) return null;
  const d = iso => Date.parse(iso + 'T12:00:00'), total = Math.round((d(lock.until) - d(lock.start)) / 864e5) + 1, day = Math.round((d(today) - d(lock.start)) / 864e5) + 1, n = Math.max(1, Math.min(total, day));
  return { day: n, totalDays: total, week: Math.ceil(n / 7), weeks: Math.ceil(total / 7), left: total - n, pct: Math.round(n / total * 100), done: day > total };
}

