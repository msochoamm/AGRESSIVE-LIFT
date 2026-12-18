// Pruebas del motor de generación (v35): calorías, macros, volumen, periodización, tiempo de sesión, descansos y menús.
// Ejecutar:  node tests/engine.test.mjs
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';
import * as X from '../js/exdb.js';
import * as N from '../js/nutrition.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b} (±${tol})`);

// 1) Gasto energético: Mifflin-St Jeor × actividad real, y suelo seguro en definición.
{
  const base = { kg: 80, h: 180, age: 30, sex: 'm' };
  const bmr = 10 * 80 + 6.25 * 180 - 5 * 30 + 5;                                     // 1780
  assert.equal(E.energy({ ...base, goal: 'maint' }).bmr, bmr);
  assert.equal(E.activity({}), 1.55);                                                  // sin datos: factor histórico
  assert.ok(E.activity({ days: 3, act: 'sedentario' }) < E.activity({ days: 5, act: 'activo' }), 'más días y más actividad = más gasto');
  near(E.activity({ days: 3, act: 'sedentario' }), 1.4, 0.001, 'factor 3 d sentado');
  const cut = E.energy({ ...base, goal: 'cut', days: 4, act: 'ligero' }), maint = E.energy({ ...base, goal: 'maint', days: 4, act: 'ligero' });
  near(cut.kcal / maint.kcal, 0.8, 0.01, 'déficit del 20 %');
  const tiny = E.energy({ kg: 45, h: 150, age: 60, sex: 'f', goal: 'cut', days: 1, act: 'sedentario' });
  assert.ok(tiny.kcal >= tiny.bmr && tiny.kcal >= 1200 && tiny.floored, 'definición nunca por debajo del basal ni de 1200 kcal');
  const bulkP = E.energy({ ...base, goal: 'bulk', level: 'principiante' }).kcal, bulkA = E.energy({ ...base, goal: 'bulk', level: 'avanzado' }).kcal;
  assert.ok(bulkP > bulkA, 'el superávit baja con la experiencia');
}

// 2) Macros: proteína por objetivo sobre el peso de referencia; grasa ≥ 25 % de las kcal; los carbos cuadran.
{
  assert.equal(E.refKg(70, 175), 70);                                                  // IMC normal: peso real
  assert.ok(E.refKg(120, 175) < 100 && E.refKg(120, 175) > 85, 'IMC alto: peso ajustado');
  const m = E.macros(2000, 70, { goal: 'cut', h: 175 });
  assert.equal(m.p, Math.round(2.2 * 70));
  assert.ok(m.f * 9 >= 0.25 * 2000 - 9, 'grasa ≥ 25 % de las kcal');
  near(4 * m.p + 4 * m.c + 9 * m.f, 2000, 6, 'las kcal cuadran');
  const legacy = E.macros(2500, 80);                                                   // sin objetivo: fórmula histórica
  assert.deepEqual([legacy.p, legacy.f], [160, 64]);
  const ini = E.initial({ kg: 80, h: 180, age: 30, sex: 'm', goal: 'bulk', days: 4, act: 'ligero', level: 'intermedio' });
  assert.equal(ini.kcal, E.energy({ kg: 80, h: 180, age: 30, sex: 'm', goal: 'bulk', days: 4, act: 'ligero', level: 'intermedio' }).kcal);
}

// 3) Volumen semanal por músculo y reparto de series.
{
  assert.ok(E.volumeAim('pecho', 'principiante') < E.volumeAim('pecho', 'intermedio'), 'principiante < intermedio');
  assert.ok(E.volumeAim('pecho', 'intermedio') < E.volumeAim('pecho', 'avanzado'), 'intermedio < avanzado');
  for (const k of Object.keys(X.DEFAULT_PICKS)) for (const lv of ['principiante', 'intermedio', 'avanzado']) assert.ok(E.volumeAim(k, lv) >= 4, `${k} ${lv}: mínimo 4 series`);
  const ss = E.splitSets(7, 2);
  assert.equal(ss.length, 2); assert.ok(ss[0] >= ss[1], 'el principal recibe más series'); assert.ok(ss.every(n => n >= 2 && n <= 4));
  assert.ok(E.splitSets(20, 2).every(n => n <= 4) && E.splitSets(1, 3).every(n => n >= 2), 'respeta 2-4 por ejercicio');
}

// 4) Periodización: el RIR baja semana a semana y la última es descarga; la autorregulación usa el rango del ejercicio.
{
  for (const lv of ['principiante', 'intermedio', 'avanzado']) {
    const p = E.rirPlan(8, lv); assert.equal(p.length, 8); assert.equal(p.at(-1), 'descarga');
    const nums = p.slice(0, -1); assert.equal(nums[0], 3);
    for (let i = 1; i < nums.length; i++) assert.ok(nums[i] <= nums[i - 1], 'el RIR nunca sube dentro del bloque');
  }
  assert.equal(E.rirPlan(8, 'avanzado').at(-2), 0); assert.equal(E.rirPlan(8, 'principiante').at(-2), 2);
  assert.match(E.rirText(E.rirPlan(8)), /S8: descarga/);
  assert.deepEqual(E.repRange('3-6'), [3, 6]); assert.deepEqual(E.repRange('raro'), [8, 12]);
  const heavy = [{ w: 100, r: 5, rir: 1, fail: 'Músculo objetivo' }, { w: 100, r: 5, rir: 1, fail: 'Músculo objetivo' }];
  assert.notEqual(E.regulate(heavy, 2, 8, [3, 6]).action, 'descarga', 'fuerza 3-6: 5 reps no es fatiga');
  assert.equal(E.regulate(heavy, 2, 8).action, 'descarga', 'con 8-12, 5 reps a RIR 1 sí lo es');
  assert.equal(E.regulate([{ w: 100, r: 6, rir: 2, fail: 'Músculo objetivo' }], 2, 8, [3, 6]).action, 'subir', 'techo del rango de fuerza → subir');
}

// 5) Descansos según objetivo: fuerza > hipertrofia > definición; compuestos > aislamientos; topes.
{
  const H = X.EXDB.find(e => e.rest === 'H'), S = X.EXDB.find(e => e.rest === 'S');
  assert.ok(H && S, 'hay ejercicios H y S en el catálogo');
  const rest = (e, o) => X.restFor(e, { r: 8, rir: 2, ...o }).sec;
  assert.ok(rest(H, { goal: 'fuerza' }) > rest(H, { goal: 'hipertrofia' }), 'fuerza > hipertrofia');
  assert.ok(rest(H, { goal: 'hipertrofia' }) > rest(H, { goal: 'definición' }), 'hipertrofia > definición');
  assert.ok(rest(H, { goal: 'hipertrofia' }) > rest(S, { goal: 'hipertrofia' }), 'compuesto > aislamiento');
  assert.ok(rest(H, { goal: 'hipertrofia' }) >= 120, 'compuesto pesado en hipertrofia ≥ 2 min');
  assert.ok(rest(H, { goal: 'fuerza', r: 3 }) >= 180, 'fuerza con 3 reps ≥ 3 min');
  assert.ok(rest(H, { goal: 'hipertrofia', level: 'avanzado', age: 50 }) > rest(H, { goal: 'hipertrofia' }), 'avanzado y ≥45 años descansan más');
  assert.ok(rest(H, { goal: 'hipertrofia', level: 'principiante' }) < rest(H, { goal: 'hipertrofia' }), 'principiante descansa algo menos');
  for (const e of X.EXDB) for (const goal of ['fuerza', 'hipertrofia', 'definición', 'mantenimiento']) for (const r of [3, 8, 15]) for (const rir of [0, 2, 4]) {
    const s = X.restFor(e, { r, rir, setNo: 4, goal, level: 'avanzado', age: 60 }).sec;
    assert.ok(s >= 30 && s <= (goal === 'fuerza' ? 300 : 240), `descanso fuera de rango: ${e.n} ${goal} ${s}`);
  }
}

// 6) Tiempo de sesión: el ajuste recorta series (aislamientos primero, mínimo 2) hasta caber en el presupuesto.
{
  const pick = k => X.EXDB.filter(e => e.k === k);
  const day = [...pick('pecho').slice(0, 2), ...pick('hombros').slice(0, 2), ...pick('triceps').slice(0, 2)].map(e => ({ ...e, sets: 4 }));
  const full = X.sessionMinutes(day);
  assert.ok(full > 45, `la sesión de prueba debe pasar de 45 min (${full})`);
  const fit = X.fitSession(day, 45);
  assert.ok(fit.min <= 45, `cabe en 45 min (${fit.min})`);
  assert.equal(fit.min, X.sessionMinutes(fit.exs));
  assert.ok(fit.exs.every(e => e.sets >= 2), 'nunca menos de 2 series');
  for (const k of ['pecho', 'hombros', 'triceps']) assert.ok(fit.exs.some(e => e.k === k), `no deja ${k} sin ejercicio`);
  const roomy = X.fitSession(day, 240); assert.equal(roomy.cut, 0); assert.equal(roomy.dropped.length, 0);
  assert.ok(X.sessionMinutes(day, { goal: 'fuerza' }) > X.sessionMinutes(day, { goal: 'definición' }), 'fuerza dura más (descansos largos)');
}

// 7) Menús: cada día cuadra la meta; los perfiles que no pueden llegar reciben un aviso.
{
  const targets = [
    { kcal: 1700, p: 130, c: 170, f: 50, kg: 60, goal: 'cut' },
    { kcal: 2200, p: 160, c: 220, f: 70, kg: 75, goal: 'maint' },
    { kcal: 3000, p: 170, c: 380, f: 85, kg: 85, goal: 'bulk' },
  ];
  const prefsList = [
    { meals: 3, budget: 'economico', proteins: ['pollo', 'huevo'], cook: 'medio', fridge: 'mixto', style: 'hibrido' },
    { meals: 4, budget: 'medio', proteins: ['pollo', 'res', 'pescado', 'huevo'], cook: 'rapido', fridge: 'si', style: 'batch', supps: ['whey'] },
    { meals: 5, budget: 'libre', proteins: ['pollo', 'res', 'pescado', 'atun', 'huevo'], cook: 'largo', fridge: 'no', style: 'dia', dietStyle: 'protein', supps: ['whey'] },
    { meals: 6, budget: 'medio', proteins: ['pollo', 'huevo', 'atun'], cook: 'medio', fridge: 'si', style: 'batch', dietStyle: 'classic' },
  ];
  let n = 0, sumK = 0, outP = 0;
  for (const t of targets) for (const pr of prefsList) for (let seed = 0; seed < 4; seed++) {
    const T = N.styleTarget(t, pr.dietStyle, t.goal, t.kg), menu = N.generateMenu(t, pr, seed, { goal: t.goal, kg: t.kg });
    const warned = menu.notes.some(x => x.startsWith('⚠️'));
    for (const day of menu.days) {
      const tot = N.dayTotals(day), dk = Math.abs(tot.k - T.kcal) / T.kcal, dp = Math.abs(tot.p - T.p) / T.p;
      n++; sumK += dk; if (dp > 0.10) outP++;
      assert.ok(dk <= 0.05 || warned, `kcal fuera de ±5 % sin aviso (${Math.round(dk * 100)} %, ${T.kcal} kcal, ${pr.meals} comidas)`);
    }
    const acc = N.menuAccuracy(menu, T); assert.ok(acc && acc.kcal >= 0 && acc.p >= 0, 'menuAccuracy devuelve desviaciones');
  }
  assert.ok(sumK / n < 0.03, `desviación media de kcal < 3 % (${(sumK / n * 100).toFixed(1)} %)`);
  assert.equal(outP, 0, `días con proteína fuera de ±10 % en perfiles no vegetarianos: ${outP}/${n}`);
  const veg = N.generateMenu({ kcal: 3000, p: 190, c: 350, f: 85 }, { meals: 3, budget: 'economico', proteins: ['legumbres', 'huevo'], restrict: ['vegetariano'], cook: 'medio', fridge: 'mixto', style: 'hibrido' }, 0, { goal: 'bulk', kg: 95 });
  const T = N.styleTarget({ kcal: 3000, p: 190, c: 350, f: 85 }, undefined, 'bulk', 95), vacc = N.menuAccuracy(veg, T);
  if (vacc.p > 0.10) assert.ok(veg.notes.some(x => x.startsWith('⚠️')), 'vegetariano que no llega a la proteína: debe avisar');
}

/* ---------------- v36 ---------------- */
const iso = (base, off) => { const d = new Date(base + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + off); return d.toISOString().slice(0, 10); };
const T0 = '2026-12-18';
/** Pesajes cada 2 días durante `days` días con una pendiente kg/semana y algo de ruido determinista. */
const series = (kg0, perWeek, days = 21, step = 2) => Array.from({ length: Math.floor(days / step) + 1 }, (_, i) => ({ d: iso(T0, -days + i * step), kg: +(kg0 + perWeek * (i * step) / 7 + [0.3, -0.2, 0.1, -0.3, 0.2][i % 5]).toFixed(1) }));

// 8) TDEE adaptativo: promedio móvil de 7 pesajes, estancamiento 10-14 días → propuesta ±100-150 kcal.
{
  const flat = series(80, 0), down = series(80, -0.5), fast = series(80, -1.2), up = series(70, 0.25);
  const t = E.weightTrend(flat, { today: T0 });
  assert.ok(t && t.days >= 10 && t.days <= 14, `ventana de 10-14 días (${t?.days})`);
  assert.ok(Math.abs(t.rate) < 0.2, `peso plano → ritmo ~0 (${t.rate})`);
  assert.ok(E.weightTrend(down, { today: T0 }).rate < -0.3, 'bajando 0.5 kg/sem se detecta');
  const stall = E.adaptiveTdee({ weights: flat, goal: 'cut', kcal: 2000, today: T0 });
  assert.equal(stall.status, 'stalled'); assert.ok(stall.delta <= -100 && stall.delta >= -150, `definición estancada: −100 a −150 (${stall.delta})`);
  assert.equal(stall.kcal, 2000 + stall.delta);
  assert.equal(E.adaptiveTdee({ weights: down, goal: 'cut', kcal: 2000, today: T0 }).status, 'ok', 'bajando a buen ritmo: sin cambios');
  const tooFast = E.adaptiveTdee({ weights: fast, goal: 'cut', kcal: 1800, today: T0 });
  assert.equal(tooFast.status, 'fast'); assert.ok(tooFast.delta >= 100 && tooFast.delta <= 150, 'bajando demasiado rápido → sube kcal');
  const bulkStall = E.adaptiveTdee({ weights: flat, goal: 'bulk', kcal: 2800, today: T0 });
  assert.equal(bulkStall.status, 'stalled'); assert.ok(bulkStall.delta >= 100 && bulkStall.delta <= 150, 'volumen estancado → +100-150');
  assert.equal(E.adaptiveTdee({ weights: up, goal: 'bulk', kcal: 2800, today: T0 }).status, 'ok', 'volumen a +0.25 kg/sem: en ritmo');
  // pocos datos, pesaje viejo y ajuste reciente: no propone nada
  assert.equal(E.adaptiveTdee({ weights: flat.slice(-3), goal: 'cut', kcal: 2000, today: T0 }).status, 'nodata');
  assert.equal(E.adaptiveTdee({ weights: flat, goal: 'cut', kcal: 2000, today: iso(T0, 6) }).status, 'stale');
  assert.equal(E.adaptiveTdee({ weights: flat, goal: 'cut', kcal: 2000, today: T0, lastChange: iso(T0, -5) }).status, 'wait');
  // Carbon: registró la comida y se pasó de la meta → no se bajan las calorías
  const log = Array.from({ length: 12 }, (_, i) => ({ d: iso(T0, -i - 1), k: 2300, b: 2000 }));
  assert.equal(E.adaptiveTdee({ weights: flat, goal: 'cut', kcal: 2000, today: T0, log }).status, 'adherence');
  const good = E.adaptiveTdee({ weights: flat, goal: 'cut', kcal: 2000, today: T0, log: log.map(x => ({ ...x, k: 2010 })) });
  assert.equal(good.status, 'stalled'); assert.ok(Math.abs(good.est - 2010) < 120, `gasto real estimado ≈ lo que come estando estable (${good.est})`);
  // suelo seguro: nunca baja del mínimo y en el mínimo sugiere moverse más
  assert.equal(E.adaptiveTdee({ weights: flat, goal: 'cut', kcal: 1500, today: T0, floor: 1500 }).status, 'floor');
  assert.equal(E.adaptiveTdee({ weights: flat, goal: 'cut', kcal: 1580, today: T0, floor: 1500 }).kcal, 1500);
  // fiesta: los pesajes ≤3 días después se ignoran
  const rave = [...flat.slice(0, -1), { d: T0, kg: 84 }];
  assert.ok(Math.abs(E.weightTrend(rave, { raveDates: [iso(T0, -1)], today: T0 }).rate) < 0.2, 'el pesaje tras la fiesta no cuenta');
}

// 9) v36 · check de recuperación: solo ajusta ese día y de forma proporcional.
{
  assert.deepEqual([E.readiness({ sleep: 0, sore: 0 }).level, E.readiness({ sleep: 1, sore: 1 }).level, E.readiness({ sleep: 2, sore: 1 }).level], ['ok', 'bajo', 'malo']);
  assert.equal(E.readiness({ sleep: 0, sore: 1 }).rirPlus, 0, 'algo de agujetas con buen sueño: plan completo');
  assert.equal(E.readiness({ sleep: 2, sore: 2 }).cutAcc, 1, 'recuperación mala: −1 serie en accesorios');
  const adv = { action: 'subir', w: 100, note: 'x' };
  assert.equal(E.easeAdvice(adv, 0), adv, 'sin ajuste no toca el consejo');
  assert.equal(E.easeAdvice(adv, 1).w, 97.5, '+1 RIR ≈ −2.5 % de carga');
}
// 10) v36 · doble progresión y estancamiento: salida concreta según el ejercicio.
{
  const rows = (ws, rs) => ws.map((w, i) => ({ d: `2026-12-0${i + 1}`, w, r: rs[i], rir: 2 }));
  assert.equal(E.plateau(rows([60, 62.5, 65], [8, 8, 8]), { rng: '6-10' }), null, 'sube carga cada sesión: sin estancamiento');
  assert.equal(E.plateau(rows([60, 60, 60], [8, 9, 10]), { rng: '6-10' }), null, 'mismo peso pero más reps: progresa');
  const micro = E.plateau(rows([60, 60, 60], [8, 8, 8]), { rng: '6-10', eq: 'barra' });
  assert.equal(micro.kind, 'micro'); assert.equal(micro.w, 61.25, 'barra: micro-carga +1.25 kg');
  assert.equal(E.plateau(rows([20, 20, 20], [10, 10, 10]), { rng: '8-12', eq: 'mancuerna' }).kind, 'range', 'mancuernas: sube el rango de reps');
  assert.equal(E.plateau(rows([60, 60, 60], [5, 5, 5]), { rng: '6-10', eq: 'barra' }).kind, 'reset', 'por debajo del rango: −10 %');
  assert.equal(E.plateau(rows([60, 60, 60, 60], [8, 8, 8, 8]), { rng: '6-10', eq: 'barra' }).kind, 'rotate', '3 sesiones estancado: rota la variante');
  assert.equal(E.plateau(rows([0, 0, 0], [12, 12, 12]), { bw: true }).kind, 'reps', 'peso corporal: más reps o lastre');
  assert.equal(E.plateau(rows([60, 60, 60], [8, 8, 8]), { rng: '6-10', today: '2026-12-02' }), null, 'solo cuenta sesiones ANTERIORES a hoy');
}
// 11) v36 · músculos prioritarios: +20 % de series semanales.
for (const k of ['pecho', 'espalda', 'gluteos']) {
  const a = E.volumeAim(k, 'intermedio', 'hipertrofia'), b = E.volumeAim(k, 'intermedio', 'hipertrofia', true);
  assert.ok(b > a && b <= Math.ceil(a * 1.2) + 1, `prioridad en ${k}: ${a} → ${b}`);
}
// 12) v36 · Expreso 25 min: solo compuestos, 2-3 series y cabe en el tiempo.
{
  const day = ['Press de banca con barra', 'Press inclinado con mancuernas', 'Aperturas en polea', 'Press militar en máquina', 'Elevaciones laterales en polea', 'Extensión de tríceps en polea']
    .map(n => X.EXDB.find(e => e.n === n)).filter(Boolean).map(e => ({ ...e, sets: 4 }));
  assert.ok(day.length >= 5, 'ejercicios de prueba en el catálogo');
  const r = X.expressSession(day, 25, { goal: 'hipertrofia' });
  assert.ok(r.min <= 25, `cabe en 25 min (${r.min})`);
  assert.ok(r.exs.every(e => e.role === 'c' && e.sets >= 2 && e.sets <= 3), 'solo compuestos a 2-3 series');
  assert.equal(new Set(r.exs.map(e => e.k)).size, r.exs.length, 'un compuesto por músculo');
  assert.ok(r.dropped.length >= 2, 'quita los aislamientos');
  const arms = X.EXDB.filter(e => e.k === 'biceps').slice(0, 3).map(e => ({ ...e, role: 'i' }));
  assert.ok(X.expressSession(arms, 25).exs.length >= 1, 'día sin compuestos: conserva al menos un ejercicio');
}
// 13) v36 · cumplimiento semanal (entreno 45 % · comida 40 % · pesajes 15 %).
{
  const d = (o = {}) => ({ plan: true, trained: true, logged: true, k: 2000, p: 150, tk: 2000, tp: 150, ...o });
  const perfect = E.compliance({ days: Array.from({ length: 7 }, () => d()), weighs: 3 });
  assert.equal(perfect.score, 100); assert.equal(perfect.level, 'elite');
  const lazy = E.compliance({ days: Array.from({ length: 7 }, () => d({ trained: false, k: 2600 })), weighs: 0 });
  assert.equal(lazy.score, 0, 'nada cumplido: 0 %');
  const half = E.compliance({ days: [d(), d({ trained: false }), d({ plan: false, k: 2500 }), d({ plan: false, logged: false, check: 'ok' })], weighs: 3 });
  assert.equal(half.train.done, 1); assert.equal(half.train.plan, 2); assert.equal(half.food.ok, 3, 'el check-in «en meta» cuenta como día de comida OK');
  assert.ok(half.score > 50 && half.score < 90, `parcial (${half.score})`);
  // hoy solo suma si ya es positivo: no baja tu nota a media tarde
  const pend = E.compliance({ days: [d(), d({ today: true, trained: false, k: 800 })], weighs: 3 });
  assert.equal(pend.score, 100, 'el día de hoy pendiente no penaliza');
  assert.ok(E.compliance({ days: [d({ trained: false })], weighs: 0 }).tip.length > 10, 'siempre da un consejo concreto');
  const el = E.compliance({ days: [d()], weighs: 3, train: { done: 2, plan: 4 } });
  assert.equal(el.train.pct, 0.5, 'calendario elástico: sesiones hechas vs. esperadas en la ventana');
  assert.equal(E.compliance({ days: [d()], weighs: 3, train: { done: 6, plan: 4 } }).train.pct, 1, 'entrenar de más no pasa del 100 %');
}
// 14) v36 · recordatorio de respaldo cada 21 días (ventana 15-30), con «más tarde».
{
  assert.equal(E.backupDue({ last: '2026-12-01', today: '2026-12-10' }), null, 'respaldo reciente: no molesta');
  assert.equal(E.backupDue({ last: '2026-11-20', today: '2026-12-18' }).days, 28);
  assert.equal(E.backupDue({ last: '2026-11-20', today: '2026-12-18', snooze: '2026-12-20' }), null, 'pospuesto');
  assert.ok(E.backupDue({ today: '2026-12-18', since: '2026-12-01' }).never, 'nunca respaldó y ya lleva > 1 semana');
  assert.equal(E.backupDue({ today: '2026-12-18', since: '2026-12-15' }), null, 'primera semana: no molesta');
}
// 15) v36 · «Comí fuera / Salva el día» y cambio de ingrediente con equivalencia exacta.
{
  const T = { kcal: 2400, p: 180, c: 250, f: 70 }, prefs = { meals: '4', proteins: ['pollo', 'huevo'], budget: 'medio', fridge: 'mixto', cook: 'medio', style: 'hibrido', carbs: ['todo'], fats: ['todo'] };
  const day = N.generateMenu(T, prefs, 0, { count: 1 }).days[0];
  assert.ok(day.length === 4, 'menú de 4 comidas');
  const r = N.rescueDay(day, T, { k: 1100, p: 35 }, 1); // el almuerzo (comida 2) fue fuera: 1100 kcal y 35 g de proteína
  assert.equal(r.mode, 'ok'); assert.equal(r.meals.length, 2, 'se reajustan solo las 2 comidas que faltan');
  near(r.total.k, T.kcal, T.kcal * 0.08, 'el día cierra cerca de la meta');
  assert.ok(r.after.k < r.before.k, 'las comidas restantes bajan de calorías');
  assert.ok(r.total.p >= T.p * 0.8, `la proteína del día se protege (${r.total.p} g)`);
  const over = N.rescueDay(day, T, { k: 2600, p: 40 }, 0);
  assert.equal(over.mode, 'over'); assert.ok(over.meals.every(m => m.items.every(it => !['carb', 'fat'].includes(N.FOODS[it.id].kind))), 'si ya te pasaste: solo proteína y verdura');
  assert.equal(N.rescueDay(day, T, { k: 600, p: 30 }, 3).mode, 'none', 'última comida: nada que reajustar');
  // equivalencias: misma proteína (±3 g), y el arroz se cambia por su equivalente en carbohidratos
  const ops = N.foodSwaps({ id: 'pechuga', g: 200 });
  assert.ok(ops.length >= 3 && ops.every(o => Math.abs(o.p - 62) <= 4), 'pechuga 200 g ≈ 62 g de proteína en cada alternativa');
  assert.ok(ops[0].same, 'primero las proteínas del mismo grupo');
  const yog = N.foodSwaps({ id: 'yogur', g: 355 }, { exclude: N.swapExclude({ budget: 'medio', proteins: ['pollo', 'huevo', 'atun'] }), n: 6 });
  assert.ok(yog.length && yog.every(o => ['dairy', 'supp'].includes(N.FOODS[o.id].kind)), `el yogur solo se cambia por lácteos/batido (${yog.map(o => o.id)})`);
  const ex = N.swapExclude({ budget: 'medio', proteins: ['pollo', 'huevo', 'atun'] });
  assert.ok(ex.includes('higado') && ex.includes('corazon') && !ex.includes('pechuga'), 'los cambios respetan las proteínas elegidas');
  assert.ok(!N.foodSwaps({ id: 'pechuga', g: 150 }, { exclude: ex }).some(o => ['higado', 'corazon', 'cerdo'].includes(o.id)), 'pechuga no se cambia por proteínas que no elegiste');
  const rice = N.foodSwaps({ id: 'arroz', g: 200 }).find(o => o.id === 'papa');
  assert.ok(rice && Math.abs(rice.c - 56) <= 3, `arroz 200 g → papa con los mismos carbohidratos (${rice?.c} g)`);
  const ml = day.find(m => m.items.some(it => it.id === 'arroz'));
  if (ml) { const idx = ml.items.findIndex(it => it.id === 'arroz'), sw = N.swapInMeal(ml, idx, N.foodSwaps(ml.items[idx]).find(o => o.id === 'papa') || N.foodSwaps(ml.items[idx])[0]);
    assert.ok(Math.abs(sw.c - ml.c) <= 6, 'la comida conserva sus carbohidratos tras el cambio'); assert.ok(!sw.items.some(it => it.id === 'arroz')); }
  // preguntas prácticas: desayunos fríos de nevera y almuerzo en tupper sin microondas
  const cold = N.generateMenu(T, { ...prefs, bfast: 'frio', lunch: 'tupper', micro: 'no' }, 0, { count: 7 });
  assert.ok(cold.days.every(ms => ms.filter(m => m.slot === 'desayuno').every(m => N.COLD.has(m.id))), 'desayunos que se comen fríos');
  assert.ok(cold.days.every(ms => ms.filter(m => m.slot === 'almuerzo').every(m => N.COLD.has(m.id))), 'almuerzos de tupper sin microondas: fríos');
  const hot = N.generateMenu(T, { ...prefs, bfast: 'caliente' }, 0, { count: 7 });
  assert.ok(hot.days.every(ms => ms.filter(m => m.slot === 'desayuno').every(m => m.prep !== 'nevera')), 'desayunos cocinados en la mañana');
  // «prepara, guarda en la nevera, saca y come»: 4 comidas frías toda la semana, variadas, con receta y en macros
  const fr = { ...prefs, meals: '4', bfast: 'frio', lunch: 'tupper', micro: 'no', proteins: ['pollo', 'huevo', 'atun', 'legumbres'], supps: ['whey'] };
  const wk = N.generateMenu(T, fr, 3, { count: 7 }), all = wk.days.flat();
  for (const sl of ['desayuno', 'almuerzo']) {
    const ms = all.filter(m => m.slot === sl), ids = new Set(ms.map(m => m.id));
    assert.ok(ms.every(m => N.COLD.has(m.id)), `${sl}: todo de nevera`);
    assert.ok(ids.size >= 4, `${sl}: al menos 4 recetas distintas en la semana (${[...ids]})`);
  }
  assert.ok(all.every(m => (m.steps || []).length > 0), 'cada comida trae su receta');
  const acc = N.menuAccuracy(wk, T); assert.ok(acc.kcal <= 0.1 && acc.p <= 0.1, `menú frío dentro de ±10 % (kcal ${acc.kcal.toFixed(3)}, P ${acc.p.toFixed(3)})`);
  // precios: referencia, precio aprendido del usuario y proyección semana/mes
  assert.equal(N.itemCost({ id: 'huevo', need: 30 }).cost, 18000, 'cubeta de 30 huevos ≈ $18.000');
  const mine = N.itemCost({ id: 'huevo', need: 30 }, { huevo: { v: 500 } }); assert.equal(mine.cost, 15000); assert.equal(mine.src, 'mine');
  assert.equal(N.itemCost({ id: 'arroz', need: 1000 }).cost, 4000, '1 kg de arroz seco');
  assert.ok(N.itemCost({ id: 'veg-brocoli', need: 500 }).cost > 0, 'cada verdura tiene precio');
  const mc = N.menuCost(wk); assert.ok(mc.total > 0 && mc.week >= mc.perDay * 6.9 && mc.month > mc.week * 4, `costo semanal ${mc.week} · día ${mc.perDay} · mes ${mc.month}`);
  assert.ok(N.groceries(wk).every(r => N.itemCost(r).src !== 'none'), 'todo lo de la lista tiene precio de referencia');
  // dietas predeterminadas: económica < media < alta, mismas calorías; respetan tus respuestas personales
  const pc = N.presetCosts(T, prefs, { seed: 1, goal: 'cut', kg: 80 });
  assert.ok(pc.economico.week < pc.medio.week && pc.medio.week < pc.libre.week, `económica ${pc.economico.week} < media ${pc.medio.week} < alta ${pc.libre.week}`);
  const pp = N.presetPrefs({ ...prefs, meals: '5', bfast: 'frio', supps: ['whey', 'creatina'] }, 'economico');
  assert.ok(pp.meals === '5' && pp.bfast === 'frio' && pp.budget === 'economico' && !pp.supps.includes('whey') && pp.supps.includes('creatina'), 'la económica quita la whey y conserva lo personal');
  assert.ok(N.presetPrefs(prefs, 'libre').supps.includes('whey'), 'la alta suma whey');
  // el corrientazo se compra hecho: no entra a la lista, se cobra aparte
  const outM = N.generateMenu(T, { ...prefs, eatsout: 'si', lunch: 'fuera' }, 0, { count: 7 });
  if (outM.days.flat().some(m => m.prep === 'fuera')) { const oc = N.menuCost(outM); assert.ok(oc.eatout > 0 && oc.all === oc.total + oc.eatout, 'corrientazos con precio aparte'); }
  // proteína por comida (Schoenfeld & Aragon 2018): con 3 comidas a 2.2 g/kg sugiere pasar a 4
  const T80 = { kcal: 2300, p: 176, c: 220, f: 70 };
  assert.ok(N.strategy({ target: T80, prefs: { meals: '3' }, goal: 'cut', kg: 80 }).some(x => /4\+ tomas/.test(x)), '3 comidas → sugiere 4+');
  assert.ok(N.strategy({ target: T80, prefs: { meals: '4' }, goal: 'cut', kg: 80 }).some(x => /zona que más músculo/.test(x)), '4 comidas → en zona');
}

{ // 16) Pausa de dieta (MATADOR): solo en definición, opcional desde la semana 4, recomendada desde la 6, nunca al final
  const DB = { goal: 'cut', start: '2026-01-05', until: '2026-03-15', kcal: 2000, tdee: 2503 };
  assert.equal(E.dietBreak({ ...DB, today: '2026-01-12' }).status, 'early');
  assert.equal(E.dietBreak({ ...DB, today: '2026-02-02' }).status, 'optional');
  const due = E.dietBreak({ ...DB, today: '2026-02-09' });
  assert.equal(due.status, 'due'); assert.equal(due.week, 6); assert.equal(due.weeks, 10);
  assert.equal(due.kcal, 2500); assert.equal(due.delta, 500); assert.equal(due.to, '2026-02-15'); assert.equal(due.until, '2026-03-22', 'la fase se alarga 1 semana');
  assert.equal(E.dietBreak({ ...DB, today: '2026-03-05' }).status, 'late', 'en las 2 últimas semanas mejor terminar');
  assert.equal(E.dietBreak({ ...DB, goal: 'bulk', today: '2026-02-09' }).status, 'na');
  const tk = { from: '2026-02-09', to: '2026-02-15', kcal: 2500 };
  assert.equal(E.dietBreak({ ...DB, today: '2026-02-12', taken: tk }).status, 'active');
  assert.equal(E.dietBreak({ ...DB, today: '2026-02-20', taken: tk }).status, 'done');
  // volumen según nivel (Iraki 2019): principiante > intermedio > avanzado, todos entre +5 y +15 %
  const b = { kg: 75, h: 178, age: 25, sex: 'm', goal: 'bulk', days: 4, act: 'ligero' }, m = E.energy({ ...b, goal: 'maint' }).kcal;
  const [p, i, a] = ['principiante', 'intermedio', 'avanzado'].map(level => E.energy({ ...b, level }).kcal / m);
  assert.ok(p > i && i > a && p <= 1.151 && a >= 1.049, `superávit ${p.toFixed(3)} / ${i.toFixed(3)} / ${a.toFixed(3)}`);
}

console.log('OK · motor v36 verificado (energía, macros, volumen, RIR, descansos, tiempo de sesión, menús, TDEE adaptativo, recuperación, estancamiento, prioridad, expreso, cumplimiento, salva el día)');
