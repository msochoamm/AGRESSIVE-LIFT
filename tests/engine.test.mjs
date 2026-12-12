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

console.log('OK · motor v35 verificado (energía, macros, volumen, RIR, descansos, tiempo de sesión, menús)');
