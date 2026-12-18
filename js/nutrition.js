// Nutricionista IA — parte DETERMINISTA: cuestionario, estrategia y menú semanal con gramos calculados.
// La IA generativa (si hay cuenta) solo conversa; los números salen de aquí (testeables).

/* ---------- Alimentos (por 100 g, peso cocido salvo avena/whey) ---------- */
// tier de costo en Colombia: 1 barato · 2 medio · 3 caro. raw = factor cocido→crudo para la lista de compras.

/** Qué lleva EXACTAMENTE la «verdura mixta»: proporciones sobre el peso total (la app nunca dice solo «verduras mixtas»). */
export const VEG_MIX = [['Zanahoria', 0.3], ['Brócoli', 0.3], ['Habichuela', 0.25], ['Tomate y cebolla', 0.15]];
export const VEG_TXT = 'zanahoria, brócoli, habichuela y tomate';
const vegId = n => 'veg-' + n.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ /g, '-');
export const vegSplit = g => VEG_MIX.map(([n, p]) => [n, g * p]);
/** En una receta, la primera vez que aparece «verduras» se aclara cuáles son (una sola vez para no alargar el texto). */
const vegSteps = steps => { let done = false; return steps.map(s => (!done && /\bverduras\b/.test(s) ? (done = true, s.replace(/\bverduras\b/, `verduras (${VEG_TXT})`)) : s)); };

/** Plan de cocina: qué comprar/cocinar y cuándo (batch cooking), cómo porcionar y recalentar. */
/** Tareas de cocina por lotes para los días [from..to] de un menú (sirve para cualquier tanda, no solo domingo/miércoles). */
export function cookTasks(menu, from, to, label) {
  const block = (from, to) => { const tot = {}, ids = new Set();
    for (let d = from; d <= to; d++) (menu.days[d] || []).forEach(m => { ids.add(m.id); if (m.prep === 'fuera') return; m.items.forEach(it => { if (FOODS[it.id]) tot[it.id] = (tot[it.id] || 0) + it.g * (FOODS[it.id].raw || 1); }); });
    return { tot, ids }; };
  const list = (tot, kind) => Object.entries(tot).filter(([id]) => FOODS[id].kind === kind).map(([id, g]) => `${FOODS[id].n.toLowerCase()} ${Math.round(g / 10) * 10} g`);
  const { tot, ids } = block(from, to), t = [], n = to - from + 1;
  const prot = list(tot, 'prot').filter(x => !/huevo|cocid/.test(x)), carb = [...list(tot, 'carb'), ...list(tot, 'prot')].filter(x => /cocid/.test(x));
  const veg = list(tot, 'veg').filter(x => !/^verduras/.test(x));
  if (prot.length) t.push(`🍗 Proteínas (peso crudo): ${prot.join(', ')}. Sazona con sal, ajo y pimienta, cocina hasta que estén bien cocidas y porciona en ${n} recipientes (uno por comida).`);
  if (carb.length) t.push(`🍚 Carbohidratos y legumbres (peso ya cocido): ${carb.join(', ')}. Cocínalos juntos y guárdalos en recipientes aparte de la proteína para que no se pongan blandos.`);
  if (tot.verduras) { const parts = vegSplit(tot.verduras).map(([n, g]) => `${n.toLowerCase()} ${Math.round(g / 10) * 10} g`);
    t.push(`🥦 Verduras, ${Math.round(tot.verduras / 10) * 10} g en total = ${parts.join(' + ')}. Lávalas y córtalas: zanahoria en rodajas finas, habichuela en trozos de 3 cm, brócoli en ramitos pequeños, tomate en cubos y cebolla en tiras. Para comer: saltea 2 min la zanahoria y la habichuela con el aceite y sal, agrega el brócoli, el tomate y la cebolla y cocina 2-3 min más (o déjalas listas crudas en la nevera).`); }
  if (veg.length) t.push(`🥦 Otras verduras: ${veg.join(', ')}. Lávalas y córtalas; saltéalas 4-5 min el mismo día de comerlas o déjalas listas crudas.`);
  if (tot.huevo) t.push(`🥚 Hierve ${Math.ceil(tot.huevo / 50 / 1.0)} huevos duros (10 min) para desayunos y snacks.`);
  if ([...ids].some(i => /d-oats/.test(i))) t.push('🥣 Avena de frasco: prepárala la noche anterior (avena + leche + whey + banano).');
  for (let d = from; d <= to; d++) { const ms = (menu.days[d] || []).filter(m => m.prep !== 'fuera'); if (!ms.length) continue;
    t.push(`🥡 Recipientes del día ${d - from + 1} — ${ms.map(m => `${m.slot}: ${m.items.map(it => it.text).join(' + ')}`).join(' | ')}.`); }
  t.push(`📦 Etiqueta cada recipiente con el día (${label}) y guarda lo de los 2 primeros días en la nevera; lo demás, en el congelador si dura más de 3-4 días.`);
  return t;
}
/** Una tanda de cocina: días = lista de arreglos de comidas (uno por día). Devuelve la lista de compras EXACTA de esos días y qué cocinar. */
export function cookBatch(days, label) {
  const menu = { days };
  return { groceries: groceries(menu), tasks: cookTasks(menu, 0, Math.max(0, days.length - 1), label) };
}
export function cookPlan(menu, prefs = {}) {
  const tasks = (from, to, label) => cookTasks(menu, from, to, label);
  return [
    { day: 'Domingo', title: 'Compra y cocina por lotes (Lun–Jue)', tasks: ['🛒 Haz la compra con la lista de la semana (revisa la pestaña "Lista de compras").', ...tasks(0, 3, 'Lun–Jue'), '⏱ Calcula 60-90 min de cocina con todo en paralelo: arroz/papa al fuego, proteína en sartén u horno y verduras al final.'] },
    { day: 'Miércoles', title: 'Reposición (Vie–Dom)', tasks: tasks(4, 6, 'Vie–Dom') },
    { day: 'Cada día', title: 'Rutina diaria (5 min)', tasks: ['🌙 La noche anterior: pasa de la nevera a la mesa lo del día siguiente y deja lista la ropa/bolso de entreno.', '⏰ Pon una alarma por cada comida con la hora del menú.', '🔥 Recalienta 2 min en microondas o sartén (proteína un poco más de tiempo), suma la verdura fresca y a comer.', (prefs.cook === 'poco' || prefs.time === 'poco') ? '⚡ Si hoy no hay tiempo: usa las comidas de 1-5 min (yogur, huevos duros, arepa con atún) y no te saltes la proteína.' : '⚡ Si un día se complica, usa las comidas rápidas del menú (1-5 min) y no te saltes la proteína.'] },
  ];
}

export const FOODS = {
  muslo: { n: 'Muslo de pollo sin piel', s: 'muslo de pollo', k: 179, p: 25, c: 0, f: 8, tier: 1, raw: 1.3, kind: 'prot' },
  pechuga: { n: 'Pechuga de pollo', s: 'pechuga', k: 165, p: 31, c: 0, f: 3.6, tier: 2, raw: 1.3, kind: 'prot' },
  molida: { n: 'Carne molida magra', s: 'carne molida', k: 215, p: 26, c: 0, f: 12, tier: 2, raw: 1.3, kind: 'prot' },
  res: { n: 'Res magra (lomo/bistec)', s: 'res magra', k: 200, p: 29, c: 0, f: 8.5, tier: 3, raw: 1.3, kind: 'prot' },
  cerdo: { n: 'Lomo de cerdo', s: 'lomo de cerdo', k: 190, p: 29, c: 0, f: 7.5, tier: 2, raw: 1.3, kind: 'prot' },
  pescado: { n: 'Tilapia / pescado blanco', s: 'pescado', k: 128, p: 26, c: 0, f: 2.7, tier: 2, raw: 1.25, kind: 'prot' },
  atun: { n: 'Atún en agua (lata)', s: 'atún', k: 116, p: 26, c: 0, f: 1, tier: 2, raw: 1, kind: 'prot' },
  huevo: { n: 'Huevo', s: 'huevo', k: 143, p: 12.6, c: 0.7, f: 9.5, tier: 1, raw: 1, kind: 'prot', unit: 50 },
  higado: { n: 'Hígado de res', s: 'hígado de res', k: 175, p: 27, c: 4, f: 5, tier: 1, raw: 1.3, kind: 'prot' },
  corazon: { n: 'Corazón de res', s: 'corazón de res', k: 165, p: 28, c: 0.1, f: 4.7, tier: 1, raw: 1.3, kind: 'prot' },
  lenteja: { n: 'Lentejas cocidas', s: 'lentejas', k: 116, p: 9, c: 20, f: 0.4, tier: 1, raw: 0.4, kind: 'prot' },
  frijol: { n: 'Fríjoles cocidos', s: 'fríjoles', k: 127, p: 8.7, c: 22.8, f: 0.5, tier: 1, raw: 0.4, kind: 'prot' },
  whey: { n: 'Proteína whey (polvo)', s: 'whey', k: 400, p: 80, c: 8, f: 6, tier: 2, raw: 1, kind: 'supp' },
  yogur: { n: 'Yogur griego natural', s: 'yogur griego', k: 59, p: 10, c: 3.6, f: 0.4, tier: 2, raw: 1, kind: 'dairy' },
  leche: { n: 'Leche descremada', s: 'leche', k: 34, p: 3.4, c: 5, f: 0.1, tier: 1, raw: 1, kind: 'dairy' },
  arroz: { n: 'Arroz cocido', s: 'arroz', k: 130, p: 2.7, c: 28, f: 0.3, tier: 1, raw: 0.4, kind: 'carb' },
  papa: { n: 'Papa cocida', s: 'papa', k: 87, p: 1.9, c: 20, f: 0.1, tier: 1, raw: 1.1, kind: 'carb' },
  platano: { n: 'Plátano maduro cocido', s: 'plátano', k: 122, p: 1, c: 32, f: 0.4, tier: 1, raw: 1.2, kind: 'carb' },
  pasta: { n: 'Pasta cocida', s: 'pasta', k: 158, p: 5.8, c: 31, f: 0.9, tier: 1, raw: 0.45, kind: 'carb' },
  avena: { n: 'Avena en hojuelas (seca)', s: 'avena', k: 389, p: 16.9, c: 66, f: 6.9, tier: 1, raw: 1, kind: 'carb' },
  pan: { n: 'Pan integral', s: 'pan integral', k: 247, p: 13, c: 41, f: 3.4, tier: 1, raw: 1, kind: 'carb' },
  arepa: { n: 'Arepa de maíz', s: 'arepa', k: 195, p: 4, c: 40, f: 1.5, tier: 1, raw: 1, kind: 'carb' },
  banano: { n: 'Banano', s: 'banano', k: 89, p: 1.1, c: 23, f: 0.3, tier: 1, raw: 1, kind: 'carb' },
  verduras: { n: 'Verduras (zanahoria, brócoli, habichuela y tomate)', s: 'verduras', k: 30, p: 2, c: 6, f: 0.2, tier: 1, raw: 1.1, kind: 'veg' },
  zuquini: { n: 'Zuquini', s: 'zuquini', k: 17, p: 1.2, c: 3.1, f: 0.3, tier: 1, raw: 1.1, kind: 'veg' },
  aguacate: { n: 'Aguacate', s: 'aguacate', k: 160, p: 2, c: 9, f: 15, tier: 1, raw: 1, kind: 'fat', cap: 80 },
  mani: { n: 'Maní', s: 'maní', k: 567, p: 26, c: 16, f: 49, tier: 1, raw: 1, kind: 'fat', cap: 20 },
  aceite: { n: 'Aceite de oliva/vegetal', s: 'aceite', k: 884, p: 0, c: 0, f: 100, tier: 1, raw: 1, kind: 'fat', cap: 15 },
  requeson: { n: 'Requesón / cottage', s: 'requesón', k: 98, p: 11, c: 3.4, f: 4.3, tier: 2, raw: 1, kind: 'dairy' },
  camote: { n: 'Batata cocida', s: 'batata', k: 90, p: 2, c: 21, f: 0.1, tier: 1, raw: 1.1, kind: 'carb' },
  yuca: { n: 'Yuca cocida', s: 'yuca', k: 160, p: 1.4, c: 38, f: 0.3, tier: 1, raw: 1.1, kind: 'carb' },
};
const MEAT = ['muslo', 'pechuga', 'molida', 'res', 'cerdo', 'pescado', 'atun', 'higado', 'corazon'];

/* ---------- Cuestionario ---------- */
export const QUESTIONS = [
  { k: 'budget', req: true, q: '¿Cuál es tu presupuesto de comida?', opts: [['economico', '💸 Económico'], ['medio', '⚖️ Medio'], ['libre', '🥩 Sin límite']] },
  { k: 'proteins', req: true, multi: true, q: '¿Qué proteínas comes o te gustan?', opts: [['pollo', 'Pollo'], ['molida', 'Carne molida'], ['res', 'Res'], ['cerdo', 'Cerdo'], ['pescado', 'Pescado'], ['atun', 'Atún'], ['huevo', 'Huevo'], ['visceras', 'Hígado/corazón'], ['legumbres', 'Lentejas/fríjol']] },
  { k: 'cook', req: true, q: '¿Cuánto tiempo tienes para cocinar por comida?', opts: [['rapido', '⚡ ≤ 15 min'], ['medio', '⏱ ~30 min'], ['largo', '👨‍🍳 Sin prisa']] },
  { k: 'fridge', req: true, q: '¿Desayunos y cenas listos en la nevera?', opts: [['si', '🧊 Sí, preparar y recalentar'], ['mixto', '🔀 Mixto'], ['no', '🍳 Cocino al momento']] },
  { k: 'style', req: true, q: '¿Cómo prefieres organizarte?', opts: [['batch', 'Batch Cooking'], ['hibrido', 'Híbrido'], ['dia', 'Cocina al Día'], ['libres', 'Macros Libres']] },
  { k: 'carbs', req: true, multi: true, q: '¿Qué carbohidratos prefieres o toleras mejor? (el resto no entra en tu menú)', opts: [['todo', '✅ Cualquiera'], ['arroz', 'Arroz'], ['papa', 'Papa'], ['platano', 'Plátano'], ['pasta', 'Pasta'], ['avena', 'Avena'], ['pan', 'Pan'], ['arepa', 'Arepa'], ['banano', 'Banano'], ['camote', 'Batata'], ['yuca', 'Yuca']] },
  { k: 'fats', req: true, multi: true, q: '¿Qué grasas prefieres o toleras mejor?', opts: [['todo', '✅ Cualquiera'], ['aguacate', 'Aguacate'], ['mani', 'Maní'], ['aceite', 'Aceite de oliva']] },
  { k: 'dislikes', q: 'Escribe los alimentos que ODIAS o te caen mal (opcional; ej. «odio el hígado y la avena, el pescado me cae pesado»)', text: true },
  { k: 'meals', req: true, q: '¿Cuántas comidas al día?', opts: [['3', '3'], ['4', '4'], ['5', '5'], ['6', '6']] },
  { k: 'restrict', q: 'Restricciones (opcional)', multi: true, opts: [['ninguna', 'Ninguna'], ['lacteos', 'Sin lácteos'], ['gluten', 'Sin gluten'], ['vegetariano', 'Vegetariano']] },
  { k: 'dietStyle', q: '¿Qué estilo de dieta quieres seguir?', opts: [['balanced', '⚖️ Equilibrado'], ['classic', '🏆 Classic'], ['protein', '💪 Alto en proteína'], ['farm', '🌾 Granja y fuerza'], ['flex', '🎲 Flexible']] },
  { k: 'eatsout', q: '¿Comes corrientazo / en la calle? (opcional)', opts: [['si', 'Sí, seguido'], ['no', 'Casi nunca']] },
  { k: 'supps', q: 'Suplementos (opcional)', multi: true, opts: [['whey', 'Whey'], ['creatina', 'Creatina'], ['ninguno', 'Ninguno']] },
  { k: 'barriers', q: '¿Qué te hace fallar en la dieta? (opcional)', multi: true, opts: [['antojos', 'Antojos'], ['tiempo', 'Falta de tiempo'], ['fuera', 'Comer fuera'], ['cocinar', 'No sé cocinar'], ['dinero', 'Presupuesto'], ['hambre', 'Mucha hambre']] },
  // v36: preguntas prácticas de preparación (lo que más decide si cumples la dieta un martes cualquiera)
  { k: 'bfast', q: '🌅 ¿Cómo quieres tus desayunos?', opts: [['noche', '🌙 Los dejo listos la noche anterior'], ['frio', '🧊 Listos en la nevera para comer frío'], ['caliente', '🍳 Los cocino en la mañana'], ['rapido', '⚡ Algo de 2 minutos']] },
  { k: 'lunch', q: '🍱 Entre semana, ¿dónde almuerzas?', opts: [['tupper', '🍱 Llevo tupper'], ['casa', '🏠 En casa'], ['fuera', '🍽️ Compro fuera']] },
  { k: 'micro', q: '🔥 ¿Tienes microondas donde almuerzas?', opts: [['si', 'Sí'], ['no', 'No: lo como frío']] },
  { k: 'prepday', q: '🔪 ¿Qué días puedes cocinar en tanda?', multi: true, opts: [['dom', 'Domingo'], ['mie', 'Miércoles'], ['noche', 'Un rato cada noche'], ['ninguno', 'Ninguno: cocino al día']] },
];
export const LABELS = { budget: 'presupuesto', proteins: 'proteínas', cook: 'tiempo de cocina', fridge: 'nevera', style: 'estilo', meals: 'comidas al día', dietStyle: 'estilo de dieta', carbs: 'carbohidratos', fats: 'grasas', dislikes: 'alimentos que no te gustan', restrict: 'restricciones', eatsout: 'comida en la calle', supps: 'suplementos', barriers: 'obstáculos', bfast: 'desayunos', lunch: 'almuerzo', micro: 'microondas', prepday: 'días de cocina' };
export const STEPS = [['profile', 'Perfil y objetivo'], ['budget', 'Presupuesto'], ['proteins', 'Proteínas'], ['cook', 'Tiempo'], ['fridge', 'Nevera'], ['style', 'Estilo'], ['carbs', 'Carbohidratos'], ['fats', 'Grasas'], ['meals', 'Comidas']];

const has = (v) => (Array.isArray(v) ? v.length > 0 : v !== undefined && v !== null && v !== '');
/** Claves obligatorias que faltan, en orden de pregunta. */
export function missing(prefs = {}, hasTarget = false) {
  const out = [];
  if (!hasTarget) out.push('profile');
  for (const [k] of STEPS.slice(1)) if (!has(prefs[k])) out.push(k);
  return out;
}
export const ready = (prefs, hasTarget) => missing(prefs, hasTarget).length === 0;

const ASK = {
  profile: 'Primero completa tu perfil (peso, altura, edad y objetivo) en la tarjeta de abajo: con eso calculo tus calorías y macros.',
  budget: '¿Qué presupuesto manejas para la comida: económico, medio o sin límite? Con eso elijo cortes de carne y alimentos que rindan.',
  proteins: '¿Qué proteínas comes o te gustan (pollo, carne molida, res, cerdo, pescado, atún, huevo, hígado/corazón, lentejas)? Dime también cuáles evitas.',
  cook: '¿Cuánto tiempo tienes para cocinar por comida: ≤15 min, ~30 min o sin prisa?',
  fridge: '¿Te sirve dejar desayunos y cenas listos en la nevera (overnight oats, pollo desmechado, bowls) para ganar rapidez?',
  style: '¿Cómo prefieres organizarte: batch cooking, híbrido, cocinar al día o macros libres?',
  carbs: '¿Qué carbohidratos prefieres o toleras mejor (arroz, papa, plátano, pasta, avena, pan, arepa, banano)? Dime también cuáles odias; si te da igual, escribe «cualquiera».',
  fats: '¿Qué grasas prefieres o toleras mejor (aguacate, maní, aceite de oliva)? Dime cuáles no soportas, o escribe «cualquiera».',
  meals: '¿Cuántas comidas haces al día: de 3 a 6?',
};
export const askFor = k => ASK[k] || '';

export function greeting(prefs, hasTarget) {
  if (ready(prefs, hasTarget)) return 'Tu perfil nutricional está completo. Abre «Tu Plan Nutricional» para ver tu estrategia, el menú de la semana y la lista de compras, o cuéntame qué quieres cambiar (presupuesto, proteínas, tiempo, nevera…).';
  return 'Soy tu nutricionista de AGRESSIVE LIFT. Antes de abrir tu plan necesito saber cómo vas a cumplir tu objetivo: tu presupuesto (¿económico?), qué proteínas comes (pollo, carne molida, huevo, hígado…), cuánto tiempo tienes para cocinar, si quieres desayunos y cenas listos en la nevera, tu estilo (batch cooking, híbrido…) y cuántas comidas haces. Puedes responder escribiendo o con los botones de abajo.';
}

/* ---------- Interpretación de texto libre ---------- */
const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const PROT_RX = { pollo: /pollo|pechuga|muslo/, molida: /molida/, res: /\bres\b|carne de res|bistec|sobrebarriga|churrasco|lomo de res/, cerdo: /cerdo|chuleta|costilla/, pescado: /pescado|tilapia|trucha|salmon|mojarra/, atun: /atun/, huevo: /huevo/, visceras: /higado|corazon|viscera|menudencia/, legumbres: /lenteja|frijol|garbanzo/ };
const FOOD_RX = { muslo: /muslo/, pechuga: /pechuga/, molida: /molida/, res: /\bres\b|bistec|lomo de res/, cerdo: /cerdo/, pescado: /pescado|tilapia/, atun: /atun/, huevo: /huevo/, higado: /higado/, corazon: /corazon/, lenteja: /lenteja/, frijol: /frijol/, whey: /whey/, yogur: /yogur/, leche: /leche/, arroz: /arroz/, papa: /\bpapa/, platano: /platano/, pasta: /pasta|espagueti/, avena: /avena/, pan: /\bpan\b/, arepa: /arepa/, banano: /banano/, zuquini: /zuquini|calabacin/, aguacate: /aguacate/, mani: /\bmani\b|cacahuate/, aceite: /aceite/, requeson: /requeson|cottage/, camote: /camote|batata/, yuca: /yuca/ };
const POLLO_RX = /\bpollo\b/;
/** Alimentos que NO se usarán por gusto: lo que la persona odia (texto libre) + los carbohidratos/grasas que no eligió. */
export function derivedExcluded(prefs = {}) {
  const out = new Set();
  for (const [key, kind] of [['carbs', 'carb'], ['fats', 'fat']]) { const sel = prefs[key] || []; if (sel.length && !sel.includes('todo')) Object.entries(FOODS).forEach(([id, f]) => { if (f.kind === kind && !sel.includes(id)) out.add(id); }); }
  norm(prefs.dislikes || '').split(/[.;\n,]|\by\b/).forEach(seg => { if (!seg.trim()) return; for (const [id, rx] of Object.entries(FOOD_RX)) if (rx.test(seg)) out.add(id); if (POLLO_RX.test(seg)) { out.add('muslo'); out.add('pechuga'); } });
  return [...out];
}
/** Devuelve { prefs, changed:[claves] } sin mutar la entrada. */
export function parse(text, prefs = {}) {
  const t = norm(text), p = { ...prefs }, changed = new Set(), set = (k, v) => { if (JSON.stringify(p[k]) !== JSON.stringify(v)) { p[k] = v; changed.add(k); } };
  if (/econom|barato|presupuesto (bajo|ajustado|limitado)|poca plata|ahorrar|no tengo mucha plata/.test(t)) set('budget', 'economico');
  else if (/presupuesto medio|presupuesto normal/.test(t)) set('budget', 'medio');
  else if (/sin limite|no importa el precio|presupuesto alto|lo que sea/.test(t)) set('budget', 'libre');
  const prot = new Set(p.proteins || []);
  t.split(/[.;\n]/).forEach(seg => {
    const neg = /no como|no consumo|evito|no me gusta|sin (carne|pollo|res|cerdo|pescado|huevo|atun)/.test(seg);
    for (const [k, rx] of Object.entries(PROT_RX)) if (rx.test(seg)) { neg ? prot.delete(k) : prot.add(k); }
  });
  if ([...prot].sort().join() !== [...(p.proteins || [])].sort().join()) set('proteins', [...prot]);
  const pickFoods = (key, kind) => { // «prefiero arroz y papa», «odio la avena», «cualquiera»
    const cur = new Set(p[key] || []); let hit = false;
    if (/cualquiera|me da igual|como de todo|todo me gusta|todos me gustan/.test(t) && !new RegExp(kind === 'carb' ? 'carbohidrat' : 'grasa').test('')) { if (/cualquier|da igual/.test(t)) { cur.clear(); cur.add('todo'); hit = true; } }
    t.split(/[.;\n]/).forEach(seg => { const neg = /odio|no (me )?(gusta|como|soporto|tolero|cae)|evito|sin /.test(seg); for (const [id, f] of Object.entries(FOODS)) if (f.kind === kind && FOOD_RX[id]?.test(seg)) { if (neg && cur.has('todo')) { cur.delete('todo'); Object.entries(FOODS).forEach(([i2, f2]) => { if (f2.kind === kind) cur.add(i2); }); } else cur.delete('todo'); if (neg) cur.delete(id); else cur.add(id); hit = true; } });
    if (hit && [...cur].sort().join() !== [...(p[key] || [])].sort().join()) set(key, [...cur]);
  };
  if (/prefiero|me gusta|cualquiera|da igual|tolero|odio|no (me )?(gusta|como|soporto|cae)|evito/.test(t)) { if (p.carbs?.length || /arroz|papa|platano|pasta|avena|pan\b|arepa|banano|carbohidrat|cualquier|da igual/.test(t)) pickFoods('carbs', 'carb'); if (p.fats?.length || /aguacate|mani\b|aceite|grasa|cualquier|da igual/.test(t)) pickFoods('fats', 'fat'); }
  if (/odio|no soporto|me cae(n)? (mal|pesad)|no me gusta|asco/.test(t) && !changed.has('proteins')) { const old = (p.dislikes || '').trim(), add = String(text).trim().slice(0, 200); if (add && !old.includes(add)) set('dislikes', (old ? old + '; ' : '') + add); }
  const mins = /(\d{1,3})\s*(min|minutos)/.exec(t);
  if (mins) set('cook', +mins[1] <= 15 ? 'rapido' : +mins[1] <= 35 ? 'medio' : 'largo');
  else if (/rapido|poco tiempo|sin tiempo|afan/.test(t)) set('cook', 'rapido');
  else if (/con calma|me gusta cocinar|tengo tiempo/.test(t)) set('cook', 'largo');
  if (/cocino al momento|fresco cada dia|no me sirve la nevera/.test(t)) set('fridge', 'no');
  else if (/nevera|tupper|meal prep|overnight|dejar listo|recalent/.test(t)) set('fridge', 'si');
  else if (/\bmixto\b/.test(t)) set('fridge', 'mixto');
  if (/batch\s*cooking|cocinar.*semana|cocino.*semana/.test(t)) { set('style', 'batch'); if (!p.fridge) set('fridge', 'si'); }
  else if (/cocina al dia|cocino.*diario|cada dia/.test(t)) set('style', 'dia');
  else if (/hibrid/.test(t)) set('style', 'hibrido');
  else if (/macros? libres|contar macros|flexible/.test(t)) set('style', 'libres');
  const meals = /\b([3-6])\s*comidas/.exec(t); if (meals) set('meals', +meals[1]);
  const rs = new Set(p.restrict || []);
  if (/vegetarian/.test(t)) rs.add('vegetariano'); if (/sin lacteos|intoleran\w* a la lactosa|no (tomo|consumo) leche/.test(t)) rs.add('lacteos');
  if (/celiac|sin gluten/.test(t)) rs.add('gluten'); if (/ninguna restriccion|como de todo|no tengo alergias/.test(t)) { rs.clear(); rs.add('ninguna'); }
  if ([...rs].sort().join() !== [...(p.restrict || [])].sort().join()) set('restrict', [...rs]);
  if (/corrientazo|calle|restaurante|domicilio|almuerzo ejecutivo/.test(t)) set('eatsout', 'si');
  const ss = new Set(p.supps || []); if (/whey|proteina en polvo/.test(t)) ss.add('whey'); if (/creatina/.test(t)) ss.add('creatina'); if (/no uso suplementos|ningun suplemento/.test(t)) { ss.clear(); ss.add('ninguno'); }
  if ([...ss].sort().join() !== [...(p.supps || []).sort()].join()) set('supps', [...ss]);
  const bs = new Set(p.barriers || []);
  [['antojos', /antojo|dulce/], ['tiempo', /sin tiempo|poco tiempo|trabajo mucho/], ['fuera', /comer fuera|salidas|corrientazo/], ['cocinar', /no se cocinar|no cocino/], ['dinero', /poca plata|sin plata|no me alcanza|presupuesto ajustado/], ['hambre', /hambre|ansiedad/]].forEach(([k, rx]) => rx.test(t) && bs.add(k));
  if ([...bs].sort().join() !== [...(p.barriers || [])].sort().join()) set('barriers', [...bs]);
  return { prefs: p, changed: [...changed] };
}
/** Respuesta de entrevista: reconoce lo entendido y pregunta lo siguiente. */
export function interviewReply(changed, prefs, hasTarget) {
  const m = missing(prefs, hasTarget), ack = changed.length ? `Anotado (${changed.map(k => LABELS[k] || k).join(', ')}). ` : '';
  if (!m.length) return `${ack}¡Perfil completo! Ya puedes abrir «Tu Plan Nutricional»: te armé estrategia, menú semanal y lista de compras. Si quieres, aún puedes decirme restricciones, suplementos o qué te hace fallar (antojos, falta de tiempo…).`;
  return `${ack}${ASK[m[0]]}${m.length > 1 ? ` (Me faltan ${m.length} datos.)` : ''}`;
}

/* ---------- Generador de menú ---------- */
const m100 = (food, g) => ({ k: food.k * g / 100, p: food.p * g / 100, c: food.c * g / 100, f: food.f * g / 100 });
const TPL = [
  { id: 'd-oats', slot: 'desayuno', name: 'Overnight oats con proteína', prep: 'nevera', mins: 3, p: { food: 'whey' }, c: 'avena', fixed: [['leche', 200], ['banano', 100]], fat: 'mani', tags: ['dairy', 'whey'] },
  { id: 'd-yogur', slot: 'desayuno', name: 'Bowl de yogur griego con avena y banano', prep: 'nevera', mins: 3, p: { food: 'yogur' }, c: 'avena', fixed: [['banano', 100]], fat: 'mani', tags: ['dairy'] },
  { id: 'd-duros', slot: 'desayuno', name: 'Huevos duros con pan integral y fruta', prep: 'nevera', mins: 3, p: { food: 'huevo' }, c: 'pan', fixed: [['banano', 100]], fat: 'mani', tags: ['egg', 'gluten'] },
  { id: 'd-calentado', slot: 'desayuno', name: 'Calentado: arroz, fríjol y huevo', prep: 'nevera', mins: 5, p: { food: 'huevo' }, c: 'arroz', fixed: [['frijol', 100]], fat: 'mani', tags: ['egg'] },
  { id: 'd-arepa', slot: 'desayuno', name: 'Arepa con {P} desmechado', prep: 'nevera', mins: 4, p: { pool: true, only: ['muslo', 'pechuga', 'res', 'cerdo', 'molida'] }, c: 'arepa', fixed: [['banano', 100]], fat: 'mani', tags: [] },
  { id: 'd-revueltos', slot: 'desayuno', name: 'Huevos revueltos con arepa y fruta', prep: 'cocinar', mins: 10, p: { food: 'huevo' }, c: 'arepa', fixed: [['banano', 100]], fat: 'aceite', tags: ['egg'] },
  { id: 'd-tostadas', slot: 'desayuno', name: 'Tostadas con huevo y aguacate', prep: 'cocinar', mins: 10, p: { food: 'huevo' }, c: 'pan', fixed: [['aguacate', 50]], tags: ['egg', 'gluten'] },
  { id: 'a-bowl', slot: 'almuerzo', name: 'Bowl de {P} con arroz y verduras', prep: 'nevera', mins: 4, p: { pool: true }, c: 'arroz', fixed: [['verduras', 150]], fat: 'aceite', tags: [] },
  { id: 'a-papa', slot: 'almuerzo', name: '{P} con papa y ensalada', prep: 'nevera', mins: 4, p: { pool: true }, c: 'papa', fixed: [['verduras', 150]], fat: 'aceite', tags: [] },
  { id: 'a-platano', slot: 'almuerzo', name: '{P} con plátano maduro y ensalada', prep: 'cocinar', mins: 25, p: { pool: true }, c: 'platano', fixed: [['verduras', 150]], fat: 'aceite', tags: [] },
  { id: 'a-pasta', slot: 'almuerzo', name: 'Pasta con {P} y verduras', prep: 'cocinar', mins: 20, p: { pool: true }, c: 'pasta', fixed: [['verduras', 150]], fat: 'aceite', tags: ['gluten'] },
  { id: 'a-corrientazo', slot: 'almuerzo', name: 'Corrientazo ajustado: {P}, arroz, fríjoles y ensalada', prep: 'fuera', mins: 0, p: { pool: true, only: ['muslo', 'pechuga', 'res', 'cerdo', 'molida', 'pescado'] }, c: 'arroz', fixed: [['frijol', 80], ['verduras', 100]], tags: [], needs: 'eatsout' },
  { id: 'a-higado', slot: 'almuerzo', name: 'Hígado encebollado con arroz y verduras', prep: 'cocinar', mins: 20, p: { pool: true, only: ['higado'] }, c: 'arroz', fixed: [['verduras', 150]], fat: 'aceite', tags: [] },
  { id: 'a-lentejas', slot: 'almuerzo', name: 'Lentejas con arroz y {P}', prep: 'nevera', mins: 4, p: { pool: true }, c: 'arroz', fixed: [['lenteja', 150], ['verduras', 100]], fat: 'aceite', tags: [], needs: 'legumbres' },
  { id: 'a-lentejas-veg', slot: 'almuerzo', name: 'Lentejas con arroz y verduras', prep: 'nevera', mins: 4, p: { food: 'lenteja' }, c: 'arroz', fixed: [['verduras', 150]], fat: 'aceite', tags: [], needs: 'veg' },
  { id: 'c-bowl', slot: 'cena', name: 'Bowl de {P}, arroz y vegetales salteados', prep: 'nevera', mins: 4, p: { pool: true }, c: 'arroz', fixed: [['verduras', 150]], fat: 'aceite', tags: [] },
  { id: 'c-papa', slot: 'cena', name: '{P} con papa al horno y ensalada', prep: 'nevera', mins: 4, p: { pool: true }, c: 'papa', fixed: [['verduras', 150]], fat: 'aceite', tags: [] },
  { id: 'c-salteado', slot: 'cena', name: 'Salteado rápido de {P} con verduras y arroz', prep: 'rapido', mins: 15, p: { pool: true, not: ['atun'] }, c: 'arroz', fixed: [['verduras', 200]], fat: 'aceite', tags: [] },
  { id: 'c-tortilla', slot: 'cena', name: 'Tortilla de huevos con verduras y papa', prep: 'rapido', mins: 12, p: { food: 'huevo' }, c: 'papa', fixed: [['verduras', 150]], fat: 'aceite', tags: ['egg'] },
  { id: 'c-atun', slot: 'cena', name: 'Atún con arroz y ensalada', prep: 'rapido', mins: 5, p: { food: 'atun' }, c: 'arroz', fixed: [['verduras', 120]], fat: 'aceite', tags: [], needs: 'atun' },
  { id: 'c-zuquini', slot: 'cena', name: 'Zuquini salteado con {P}', prep: 'rapido', mins: 15, p: { pool: true, only: ['corazon', 'higado', 'molida'] }, c: 'arroz', fixed: [['zuquini', 250]], fat: 'aceite', tags: [] },
  { id: 's-yogur', slot: 'snack', name: 'Yogur griego con banano', prep: 'nevera', mins: 1, p: { food: 'yogur' }, c: 'banano', fixed: [], fat: 'mani', tags: ['dairy'] },
  { id: 's-batido', slot: 'snack', name: 'Batido de whey con banano y leche', prep: 'rapido', mins: 3, p: { food: 'whey' }, c: 'banano', fixed: [['leche', 200]], fat: 'mani', tags: ['dairy', 'whey'] },
  { id: 's-huevos', slot: 'snack', name: 'Huevos duros con fruta', prep: 'nevera', mins: 2, p: { food: 'huevo' }, c: 'banano', fixed: [], fat: 'mani', tags: ['egg'] },
  { id: 's-atun', slot: 'snack', name: 'Atún con arepa', prep: 'rapido', mins: 3, p: { food: 'atun' }, c: 'arepa', fixed: [], fat: 'mani', tags: [], needs: 'atun' },
  { id: 's-sandwich', slot: 'snack', name: 'Sándwich de {P} desmechado', prep: 'nevera', mins: 3, p: { pool: true, only: ['muslo', 'pechuga', 'atun', 'res', 'cerdo'] }, c: 'pan', fixed: [], fat: 'mani', tags: ['gluten'] },
  // v34: más variedad (desayunos, almuerzos, cenas y snacks) para no aburrirse
  { id: 'd-pericos', slot: 'desayuno', name: 'Huevos pericos con arepa y fruta', prep: 'cocinar', mins: 10, p: { food: 'huevo' }, c: 'arepa', fixed: [['verduras', 60], ['banano', 100]], fat: 'aceite', tags: ['egg'] },
  { id: 'd-pancakes', slot: 'desayuno', name: 'Pancakes de avena y whey con banano', prep: 'cocinar', mins: 12, p: { food: 'whey' }, c: 'avena', fixed: [['banano', 100], ['huevo', 50]], fat: 'mani', tags: ['whey', 'dairy', 'egg'] },
  { id: 'd-requeson', slot: 'desayuno', name: 'Requesón con avena, banano y maní', prep: 'nevera', mins: 3, p: { food: 'requeson' }, c: 'avena', fixed: [['banano', 100]], fat: 'mani', tags: ['dairy'] },
  { id: 'd-omelette', slot: 'desayuno', name: 'Omelette de verduras con pan integral', prep: 'cocinar', mins: 10, p: { food: 'huevo' }, c: 'pan', fixed: [['verduras', 80]], fat: 'aceite', tags: ['egg', 'gluten'] },
  { id: 'd-papa-huevo', slot: 'desayuno', name: 'Papa salteada con huevo revuelto', prep: 'cocinar', mins: 12, p: { food: 'huevo' }, c: 'papa', fixed: [['verduras', 60]], fat: 'aceite', tags: ['egg'] },
  { id: 'd-camote', slot: 'desayuno', name: 'Batata con huevos y aguacate', prep: 'cocinar', mins: 12, p: { food: 'huevo' }, c: 'camote', fixed: [['aguacate', 40]], tags: ['egg'] },
  { id: 'd-avena-cocida', slot: 'desayuno', name: 'Avena cocida con whey, banano y maní', prep: 'cocinar', mins: 6, p: { food: 'whey' }, c: 'avena', fixed: [['leche', 200], ['banano', 100]], fat: 'mani', tags: ['whey', 'dairy'] },
  { id: 'a-albondigas', slot: 'almuerzo', name: 'Albóndigas de {P} con arroz y ensalada', prep: 'nevera', mins: 5, p: { pool: true, only: ['molida', 'res', 'pechuga', 'muslo'] }, c: 'arroz', fixed: [['verduras', 150]], fat: 'aceite', tags: [] },
  { id: 'a-guisado', slot: 'almuerzo', name: '{P} guisado con papa y verduras', prep: 'nevera', mins: 5, p: { pool: true, not: ['atun'] }, c: 'papa', fixed: [['verduras', 120]], fat: 'aceite', tags: [] },
  { id: 'a-bolonesa', slot: 'almuerzo', name: 'Pasta a la boloñesa con {P}', prep: 'cocinar', mins: 20, p: { pool: true, only: ['molida', 'res', 'cerdo'] }, c: 'pasta', fixed: [['verduras', 100]], fat: 'aceite', tags: ['gluten'] },
  { id: 'a-yuca', slot: 'almuerzo', name: '{P} con yuca y ensalada', prep: 'cocinar', mins: 25, p: { pool: true }, c: 'yuca', fixed: [['verduras', 150]], fat: 'aceite', tags: [] },
  { id: 'a-camote', slot: 'almuerzo', name: '{P} con batata asada y ensalada', prep: 'cocinar', mins: 30, p: { pool: true }, c: 'camote', fixed: [['verduras', 150]], fat: 'aceite', tags: [] },
  { id: 'a-sancocho', slot: 'almuerzo', name: 'Sopa tipo sancocho de {P} con papa y yuca', prep: 'nevera', mins: 5, p: { pool: true, only: ['muslo', 'pechuga', 'res', 'cerdo'] }, c: 'papa', fixed: [['yuca', 100], ['verduras', 120]], fat: 'aceite', tags: [] },
  { id: 'a-frijoles', slot: 'almuerzo', name: 'Fríjoles con arroz, {P} y aguacate', prep: 'nevera', mins: 5, p: { pool: true }, c: 'arroz', fixed: [['frijol', 150], ['verduras', 80], ['aguacate', 40]], tags: [], needs: 'legumbres' },
  { id: 'a-pescado', slot: 'almuerzo', name: 'Pescado al horno con papa y verduras', prep: 'cocinar', mins: 25, p: { pool: true, only: ['pescado'] }, c: 'papa', fixed: [['verduras', 150]], fat: 'aceite', tags: [] },
  { id: 'a-burger', slot: 'almuerzo', name: 'Hamburguesa casera fit de {P} con pan integral y papa', prep: 'cocinar', mins: 20, p: { pool: true, only: ['molida', 'res', 'pechuga'] }, c: 'pan', fixed: [['papa', 150], ['verduras', 80]], fat: 'aceite', tags: ['gluten'] },
  { id: 'a-wok', slot: 'almuerzo', name: 'Salteado tipo wok de {P} con arroz y verduras', prep: 'rapido', mins: 15, p: { pool: true, not: ['atun'] }, c: 'arroz', fixed: [['verduras', 200]], fat: 'aceite', tags: [] },
  { id: 'c-pasta', slot: 'cena', name: 'Pasta con {P} y verduras salteadas', prep: 'rapido', mins: 18, p: { pool: true }, c: 'pasta', fixed: [['verduras', 150]], fat: 'aceite', tags: ['gluten'] },
  { id: 'c-sopa', slot: 'cena', name: 'Sopa de {P} con papa y verduras', prep: 'nevera', mins: 5, p: { pool: true, not: ['atun'] }, c: 'papa', fixed: [['verduras', 200]], fat: 'aceite', tags: [] },
  { id: 'c-camote', slot: 'cena', name: '{P} con batata y ensalada', prep: 'nevera', mins: 5, p: { pool: true }, c: 'camote', fixed: [['verduras', 150]], fat: 'aceite', tags: [] },
  { id: 'c-arepa', slot: 'cena', name: 'Arepa rellena de {P} con aguacate', prep: 'rapido', mins: 10, p: { pool: true, only: ['muslo', 'pechuga', 'res', 'cerdo', 'molida'] }, c: 'arepa', fixed: [['aguacate', 50], ['verduras', 60]], tags: [] },
  { id: 'c-pescado', slot: 'cena', name: 'Pescado a la plancha con papa y ensalada', prep: 'rapido', mins: 15, p: { pool: true, only: ['pescado'] }, c: 'papa', fixed: [['verduras', 150]], fat: 'aceite', tags: [] },
  { id: 's-requeson', slot: 'snack', name: 'Requesón con banano y maní', prep: 'nevera', mins: 1, p: { food: 'requeson' }, c: 'banano', fixed: [], fat: 'mani', tags: ['dairy'] },
  { id: 's-arepa-huevo', slot: 'snack', name: 'Arepa con huevo', prep: 'rapido', mins: 6, p: { food: 'huevo' }, c: 'arepa', fixed: [], fat: 'aceite', tags: ['egg'] },
  { id: 's-avena-whey', slot: 'snack', name: 'Avena batida con whey y leche', prep: 'rapido', mins: 3, p: { food: 'whey' }, c: 'avena', fixed: [['leche', 150]], tags: ['whey', 'dairy'] },
  { id: 's-yogur-avena', slot: 'snack', name: 'Yogur griego con avena y fruta', prep: 'nevera', mins: 1, p: { food: 'yogur' }, c: 'avena', fixed: [['banano', 80]], fat: 'mani', tags: ['dairy'] },
  { id: 's-pan-atun', slot: 'snack', name: 'Pan integral con atún', prep: 'rapido', mins: 4, p: { food: 'atun' }, c: 'pan', fixed: [], tags: ['gluten'], needs: 'atun' },
  // v36: comidas que se comen FRÍAS (tupper sin microondas, nevera de la oficina)
  { id: 'a-ensalada', slot: 'almuerzo', name: 'Ensalada fría de {P} con papa y verduras', prep: 'nevera', mins: 5, p: { pool: true, not: ['higado', 'corazon', 'huevo', 'lenteja', 'frijol'] }, c: 'papa', fixed: [['verduras', 180]], fat: 'aceite', tags: [] },
  { id: 'a-arroz-frio', slot: 'almuerzo', name: 'Ensalada de arroz con {P}, verduras y limón', prep: 'nevera', mins: 5, p: { pool: true, not: ['higado', 'corazon', 'huevo', 'lenteja', 'frijol'] }, c: 'arroz', fixed: [['verduras', 150]], fat: 'aceite', tags: [] },
  { id: 'a-wrap', slot: 'almuerzo', name: 'Sándwich grande de {P} con verduras', prep: 'nevera', mins: 5, p: { pool: true, only: ['pechuga', 'muslo', 'atun', 'res', 'cerdo'] }, c: 'pan', fixed: [['verduras', 100]], fat: 'aguacate', tags: ['gluten'] },
  { id: 'c-ensalada', slot: 'cena', name: 'Ensalada completa de {P} con batata', prep: 'nevera', mins: 5, p: { pool: true, not: ['higado', 'corazon', 'huevo', 'lenteja', 'frijol'] }, c: 'camote', fixed: [['verduras', 180]], fat: 'aceite', tags: [] },
  // v36: clásicos de las webs fit (meal prep de desayunos, changua, pancakes sin whey, chili en tanda)
  { id: 'd-muffins', slot: 'desayuno', name: 'Muffins de huevo y verduras con arepa', prep: 'nevera', mins: 2, p: { food: 'huevo' }, c: 'arepa', fixed: [['verduras', 80]], fat: 'aceite', tags: ['egg'] },
  { id: 'd-changua', slot: 'desayuno', name: 'Changua con huevo y pan integral', prep: 'cocinar', mins: 10, p: { food: 'huevo' }, c: 'pan', fixed: [['leche', 250]], tags: ['egg', 'dairy', 'gluten'] },
  { id: 'd-pancake-huevo', slot: 'desayuno', name: 'Pancakes de avena, huevo y banano', prep: 'cocinar', mins: 12, p: { food: 'huevo' }, c: 'avena', fixed: [['banano', 100]], tags: ['egg'] },
  { id: 'a-chili', slot: 'almuerzo', name: 'Chili de {P} con fríjoles y arroz', prep: 'nevera', mins: 5, p: { pool: true, only: ['molida', 'res', 'pechuga', 'muslo'] }, c: 'arroz', fixed: [['frijol', 120], ['verduras', 100]], fat: 'aceite', tags: [], needs: 'legumbres' },
  { id: 's-muffins', slot: 'snack', name: 'Muffins de huevo con fruta', prep: 'nevera', mins: 1, p: { food: 'huevo' }, c: 'banano', fixed: [['verduras', 40]], tags: ['egg'] },
  // v36: «prepara, guarda en la nevera, saca y come» — tandas de 3-4 días que se comen frías o con 1 min de microondas
  { id: 'd-oats-yogur', slot: 'desayuno', name: 'Overnight oats con yogur griego (sin whey)', prep: 'nevera', mins: 2, p: { food: 'yogur' }, c: 'avena', fixed: [['leche', 100], ['banano', 100]], fat: 'mani', tags: ['dairy'] },
  { id: 'd-oats-cacao', slot: 'desayuno', name: 'Overnight oats de cacao y banano', prep: 'nevera', mins: 2, p: { food: 'whey' }, c: 'avena', fixed: [['leche', 200], ['banano', 100]], fat: 'mani', tags: ['dairy', 'whey'] },
  { id: 'd-parfait', slot: 'desayuno', name: 'Parfait de yogur, avena y fruta en frasco', prep: 'nevera', mins: 1, p: { food: 'yogur' }, c: 'avena', fixed: [['banano', 80]], fat: 'mani', tags: ['dairy'] },
  { id: 'd-sandwich-huevo', slot: 'desayuno', name: 'Sándwich de huevo duro y aguacate', prep: 'nevera', mins: 2, p: { food: 'huevo' }, c: 'pan', fixed: [['aguacate', 40], ['verduras', 40]], tags: ['egg', 'gluten'] },
  { id: 'd-arepa-atun', slot: 'desayuno', name: 'Arepa con ensalada fría de atún', prep: 'nevera', mins: 2, p: { food: 'atun' }, c: 'arepa', fixed: [['verduras', 60]], fat: 'aguacate', tags: [], needs: 'atun' },
  { id: 'd-arepa-congelada', slot: 'desayuno', name: 'Arepas rellenas de huevo y fríjol (tanda congelable)', prep: 'nevera', mins: 3, p: { food: 'huevo' }, c: 'arepa', fixed: [['frijol', 60]], fat: 'aceite', tags: ['egg'] },
  { id: 'a-pasta-fria', slot: 'almuerzo', name: 'Ensalada de pasta fría con {P} y verduras', prep: 'nevera', mins: 3, p: { pool: true, not: ['higado', 'corazon', 'huevo', 'lenteja', 'frijol'] }, c: 'pasta', fixed: [['verduras', 150]], fat: 'aceite', tags: ['gluten'] },
  { id: 'a-lentejas-fria', slot: 'almuerzo', name: 'Ensalada fría de lentejas con {P} y arroz', prep: 'nevera', mins: 3, p: { pool: true, not: ['higado', 'corazon', 'lenteja', 'frijol'] }, c: 'arroz', fixed: [['lenteja', 150], ['verduras', 120]], fat: 'aceite', tags: [], needs: 'legumbres' },
  { id: 'a-burrito-bowl', slot: 'almuerzo', name: 'Burrito bowl de {P}, arroz, fríjol y aguacate', prep: 'nevera', mins: 3, p: { pool: true, not: ['higado', 'corazon', 'huevo', 'lenteja', 'frijol'] }, c: 'arroz', fixed: [['frijol', 100], ['verduras', 80], ['aguacate', 40]], tags: [], needs: 'legumbres' },
  { id: 'a-atun-pasta', slot: 'almuerzo', name: 'Ensalada de pasta con atún, verduras y limón', prep: 'nevera', mins: 3, p: { food: 'atun' }, c: 'pasta', fixed: [['verduras', 150]], fat: 'aceite', tags: ['gluten'], needs: 'atun' },
  { id: 'c-bowl-frio', slot: 'cena', name: 'Bowl frío de {P}, arroz y verduras con limón', prep: 'nevera', mins: 3, p: { pool: true, not: ['higado', 'corazon', 'huevo', 'lenteja', 'frijol'] }, c: 'arroz', fixed: [['verduras', 180]], fat: 'aceite', tags: [] },
  { id: 'c-atun-papa', slot: 'cena', name: 'Ensalada de atún con papa y verduras', prep: 'nevera', mins: 3, p: { food: 'atun' }, c: 'papa', fixed: [['verduras', 150]], fat: 'aceite', tags: [], needs: 'atun' },
  { id: 's-oats-mini', slot: 'snack', name: 'Mini overnight oats con yogur', prep: 'nevera', mins: 1, p: { food: 'yogur' }, c: 'avena', fixed: [['leche', 80]], tags: ['dairy'] },
  { id: 's-batido-yogur', slot: 'snack', name: 'Batido de yogur, avena y banano en botella', prep: 'nevera', mins: 1, p: { food: 'yogur' }, c: 'banano', fixed: [['leche', 150], ['avena', 20]], tags: ['dairy'] },
  { id: 's-arepa-pollo', slot: 'snack', name: 'Arepa con {P} desmechado (fría)', prep: 'nevera', mins: 1, p: { pool: true, only: ['muslo', 'pechuga', 'res', 'cerdo'] }, c: 'arepa', fixed: [], tags: [] },
  { id: 's-huevos-papa', slot: 'snack', name: 'Huevos duros con papa y sal', prep: 'nevera', mins: 1, p: { food: 'huevo' }, c: 'papa', fixed: [], tags: ['egg'] },
  { id: 's-requeson-pan', slot: 'snack', name: 'Pan integral con requesón y banano', prep: 'nevera', mins: 2, p: { food: 'requeson' }, c: 'pan', fixed: [['banano', 60]], tags: ['dairy', 'gluten'] },
  { id: 's-atun-papa', slot: 'snack', name: 'Ensalada de atún con papa', prep: 'nevera', mins: 1, p: { food: 'atun' }, c: 'papa', fixed: [['verduras', 60]], fat: 'aceite', tags: [], needs: 'atun' },
];
/* v36: comidas que se pueden comer frías, sin recalentar. Las usa la pregunta de desayunos («listos en la nevera para comer frío») y la de microondas. */
export const COLD = new Set(['d-oats', 'd-yogur', 'd-duros', 'd-requeson', 's-yogur', 's-huevos', 's-sandwich', 's-requeson', 's-yogur-avena', 's-pan-atun', 's-batido', 'a-ensalada', 'a-arroz-frio', 'a-wrap', 'a-papa', 'c-ensalada', 'c-papa', 'd-muffins', 's-muffins',
  'd-oats-yogur', 'd-oats-cacao', 'd-parfait', 'd-sandwich-huevo', 'd-arepa-atun', 'a-pasta-fria', 'a-lentejas-fria', 'a-burrito-bowl', 'a-atun-pasta', 'c-bowl-frio', 'c-atun-papa',
  's-oats-mini', 's-batido-yogur', 's-arepa-pollo', 's-huevos-papa', 's-requeson-pan', 's-atun-papa']);

/* Recetas de preparación por plantilla. {P} = proteína del día. Las cantidades son las que muestra cada comida. */
const COOK_P = '{COOK}';
/** Cómo cocinar CADA proteína (tiempos y punto exactos). Reemplaza al token {COOK} según la proteína del día. */
const COOK = {
  muslo: 'Sazona el muslo de pollo con sal, ajo en polvo y pimienta. Sartén a fuego medio, tapado, 6-7 min por lado (airfryer: 180 °C, 15 min) hasta que no quede rosado por dentro.',
  pechuga: 'Aplana la pechuga con la palma para que quede pareja y sazónala con sal, ajo y pimienta. Sartén a fuego medio 5-6 min por lado (airfryer: 180 °C, 12 min) hasta que no quede rosada.',
  molida: 'Sofríe la carne molida con sal, ajo y cebolla 8-10 min, desmenuzándola con la cuchara, hasta que no quede rosada.',
  res: 'Sazona la res con sal y pimienta. Sartén bien caliente 3-4 min por lado (punto medio) y déjala reposar 3 min antes de cortarla.',
  cerdo: 'Sazona el lomo de cerdo con sal, ajo y pimienta. Sartén a fuego medio 5-6 min por lado hasta que no quede rosado.',
  pescado: 'Sazona el pescado con sal, ajo y limón. Plancha o sartén 3-4 min por lado hasta que se desmenuce con el tenedor.',
  atun: 'Abre la lata de atún, escúrrelo y mézclalo con limón, sal, pimienta y un poco de cebolla picada. No se cocina.',
  huevo: 'Revuelve los huevos en sartén antiadherente con una gota de aceite, 2-3 min a fuego medio.',
  higado: 'Sofríe cebolla 3 min, agrega el hígado en tiras y cocina 2-3 min por lado; no lo pases de tiempo porque se endurece.',
  corazon: 'Corta el corazón en tiras finas, sazona y saltea a fuego alto 5-6 min hasta que no quede rosado.',
  lenteja: 'Calienta las lentejas con un chorrito de agua, sal y cebolla 5 min.',
  frijol: 'Calienta los fríjoles con un chorrito de agua, sal y cebolla 5 min.',
};
const cookFor = pf => COOK[pf] || COOK.muslo;
const RECIPES = {
  'd-oats': ['En un frasco mezcla la avena con la leche y la whey hasta que no queden grumos.', 'Añade el banano en rodajas y el maní por encima.', 'Tapa y deja en la nevera mínimo 4 horas (ideal de un día para otro). Se come frío o tibio.'],
  'a-ensalada': [COOK_P + ' Deja enfriar y córtalo en cubos.', 'Cocina la papa en cubos 12-15 min en agua con sal; escúrrela y deja enfriar.', 'Mezcla con las verduras picadas, limón, sal y el aceite. Guarda en tupper: se come FRÍA, aguanta 3 días en nevera.'],
  'a-arroz-frio': [COOK_P + ' Deja enfriar y desmenúzalo o córtalo en tiras.', 'Usa arroz ya cocido y frío (mejor del día anterior).', 'Mezcla arroz, proteína y verduras picadas con limón, sal y el aceite. Tupper a la nevera: se come frío.'],
  'a-wrap': [COOK_P + ' Córtalo en tiras finas.', 'Arma el sándwich con el pan, la proteína, las verduras y el aguacate machacado con sal y limón.', 'Envuélvelo en papel aluminio o en un tupper: aguanta frío hasta el almuerzo.'],
  'c-ensalada': [COOK_P, 'Cocina la batata en cubos 15 min (o al horno 25 min a 200 °C) y deja enfriar.', 'Mezcla todo con las verduras, limón, sal y el aceite. Se come fría o a temperatura ambiente.'],
  'd-muffins': ['Bate los huevos con sal y pimienta y agrega las verduras picadas muy finas.', 'Reparte en un molde de muffins (o en tazas) untado con una gota de aceite y hornea 18-20 min a 180 °C (o 2-3 min por taza en el microondas).', 'Haz los de 3-4 días de una vez: en tupper duran 4 días en la nevera. Se comen fríos o con 30 s de microondas, junto a la arepa.'],
  'd-changua': ['Calienta la leche con una pizca de sal, cebolla larga y cilantro picados.', 'Cuando hierva, baja el fuego, casca los huevos dentro uno a uno y déjalos cuajar 3-4 min sin revolver.', 'Sirve con el pan integral tostado en trozos (como el calado tradicional).'],
  'd-pancake-huevo': ['Tritura la avena y mézclala con los huevos y medio banano aplastado hasta tener una masa espesa.', 'Cocina porciones en sartén antiadherente a fuego medio, 2 min por lado.', 'Sirve con el resto del banano en rodajas. Sin whey: toda la proteína sale del huevo.'],
  'a-chili': [COOK_P + ' Córtalo en trozos pequeños o desmenúzalo.', 'Sofríe cebolla, ajo y tomate picados con el aceite 3 min; agrega comino, paprika y sal.', 'Suma la proteína, los fríjoles cocidos y las verduras; 10 min a fuego bajo hasta que espese. Sirve con el arroz. Aguanta 4 días en nevera y se congela perfecto.'],
  's-muffins': ['Saca 2-3 muffins de huevo de la tanda (receta del desayuno) y acompáñalos con la fruta.', 'Se comen fríos: ideales para el bolso o la oficina.'],
  'd-oats-yogur': ['En 3-4 frascos reparte la avena, el yogur griego y la leche; mezcla bien.', 'Pon el banano en rodajas y el maní encima solo el día que lo comas (así no se oscurece).', 'Tapa y a la nevera: aguantan 3-4 días. Se comen fríos, directo del frasco.'],
  'd-oats-cacao': ['En cada frasco mezcla la avena, la leche, la whey y 1 cdita de cacao en polvo sin azúcar hasta que no queden grumos.', 'Añade el banano aplastado (endulza solo) y el maní por encima.', 'Nevera mínimo 4 h; prepara 3-4 frascos el domingo y duran hasta el jueves.'],
  'd-parfait': ['En frascos de vidrio arma capas: yogur, avena, banano en rodajas y otra capa de yogur.', 'El maní va en una bolsita aparte para que siga crocante.', 'Duran 3 días en la nevera: saca, mezcla y come.'],
  'd-sandwich-huevo': ['Cocina una tanda de huevos duros (10 min) y guárdalos con cáscara: duran 7 días en la nevera.', 'Por la mañana pela, corta en rodajas y arma el sándwich con el aguacate machacado con sal y limón y las verduras en tiras.', 'Si lo armas la noche anterior, envuélvelo bien y pon el aguacate en el centro para que no ablande el pan.'],
  'd-arepa-atun': ['Mezcla el atún escurrido con las verduras picadas finas, limón, sal y pimienta: es la ensalada base para 3 días (tupper bien cerrado).', 'Calienta o tuesta la arepa 1-2 min (o cómela a temperatura ambiente).', 'Sirve la ensalada de atún encima con el aguacate en láminas.'],
  'd-arepa-congelada': ['Abre las arepas y rellénalas con huevo revuelto (cocinado con una gota de aceite) y los fríjoles cocidos y algo aplastados.', 'Envuelve cada una en papel aluminio o film: 4 días en nevera o 1 mes en el congelador.', 'Para comer: 1-2 min en microondas o sartén tapada (del congelador, pásala a la nevera la noche anterior).'],
  'a-pasta-fria': [COOK_P + ' Deja enfriar y córtalo en cubos o tiras.', 'Cocina la pasta al dente, pásala por agua fría y escúrrela bien.', 'Mezcla con las verduras picadas, limón, sal, orégano y el aceite. Reparte en tuppers: 3-4 días en nevera, se come fría.'],
  'a-lentejas-fria': ['Usa lentejas cocidas y bien escurridas (frías).', COOK_P + ' Deja enfriar y córtalo en trozos.', 'Mezcla lentejas, arroz frío, proteína y verduras picadas con limón, comino, sal y el aceite. Tupper a la nevera: 3-4 días, se come fría.'],
  'a-burrito-bowl': [COOK_P + ' Sazónalo con comino y paprika y córtalo en tiras.', 'En cada tupper pon arroz, fríjoles cocidos, la proteína y las verduras (tomate, cebolla, cilantro).', 'El aguacate se agrega al comer (o con limón por encima para que no se oxide). 3-4 días en nevera; frío o 1 min de microondas.'],
  'a-atun-pasta': ['Cocina la pasta al dente, pásala por agua fría y escúrrela.', 'Mezcla con el atún escurrido, las verduras picadas, limón, sal y el aceite.', 'Reparte en tuppers: 3 días en nevera. Se come fría: perfecta sin microondas.'],
  'c-bowl-frio': [COOK_P + ' Deja enfriar y desmenúzalo.', 'Enfría el arroz rápido (extendido en una bandeja) y guárdalo en menos de 1 h.', 'Arma los bowls con arroz, proteína y verduras crudas o salteadas; limón, sal y el aceite al servir. 3-4 días en nevera.'],
  'c-atun-papa': ['Cocina la papa en cubos 12-15 min y deja enfriar.', 'Mezcla con el atún escurrido, las verduras picadas, limón, sal y el aceite.', 'Tupper a la nevera: 3 días. Se come fría.'],
  's-oats-mini': ['En frascos pequeños mezcla la avena con el yogur y la leche.', 'Tapa y deja en la nevera desde la noche anterior (aguantan 3 días).', 'Saca y come: ideal para media tarde.'],
  's-batido-yogur': ['Licúa el yogur, la leche, la avena y el banano.', 'Guarda en botella bien tapada en la nevera: máximo 2 días.', 'Agita antes de tomar.'],
  's-arepa-pollo': [COOK_P + ' Desmecha la proteína y guárdala en tupper (3-4 días).', 'Rellena la arepa con la proteína desmechada fría (con un poco de limón y sal).', 'Envuélvela para llevar; se come fría o con 30 s de microondas.'],
  's-huevos-papa': ['Cocina una tanda de huevos duros (10 min) y de papas pequeñas (15-20 min).', 'Guarda en tupper: huevos con cáscara 7 días, papa cocida 3-4 días.', 'Saca la porción, pela y come con sal y pimienta.'],
  's-requeson-pan': ['Unta el requesón en el pan integral.', 'Pon el banano en rodajas encima (y una pizca de canela si quieres).', 'Para llevar, lleva el requesón en un frasco y arma al momento.'],
  's-atun-papa': ['Cocina papas en cubos (tanda para 3 días) y deja enfriar.', 'Mezcla la porción con el atún escurrido, las verduras picadas, limón, sal y el aceite.', 'Tupper a la nevera: 3 días. Se come fría.'],
  'd-yogur': ['Pon el yogur griego en un bowl.', 'Agrega la avena y el banano en rodajas.', 'Termina con el maní picado. Listo en 3 min, sin cocinar.'],
  'd-duros': ['Cocina los huevos en agua hirviendo 10 min; pásalos a agua fría y pélalos.', 'Sirve con el pan integral y el banano.', 'Puedes dejar los huevos duros hechos en la nevera hasta 4 días.'],
  'd-calentado': ['Calienta el arroz y los fríjoles ya cocidos en una sartén con un chorrito de agua.', 'Aparte, fríe o revuelve los huevos en poco aceite hasta que cuajen.', 'Sirve todo junto y añade el maní o cebolla picada si quieres.'],
  'd-arepa': ['Cocina {P}, desmenúzalo y mézclalo con sal y un poco de cebolla.', 'Asa la arepa en sartén antioquia o tostadora hasta que dore.', 'Rellena con {P} desmechado y acompaña con el banano.'],
  'd-revueltos': ['Bate los huevos con sal y pimienta.', 'Calienta el aceite a fuego medio y vierte los huevos; mueve suave hasta que cuajen.', 'Asa la arepa y sirve con el banano.'],
  'd-tostadas': ['Tuesta el pan.', 'Cocina los huevos al gusto (fritos o revueltos) en poco aceite.', 'Pon el aguacate en láminas sobre el pan y los huevos encima, con sal y limón.'],
  'a-bowl': ['Cocina o recalienta el arroz.', COOK_P, 'Saltea las verduras 4-5 min con el aceite, sal y ajo.', 'Arma el bowl: arroz, verduras y {P} encima.'],
  'a-papa': [COOK_P, 'Cocina la papa en agua con sal 15-20 min hasta que se pinche fácil (o al horno a 200 °C unos 30 min).', 'Prepara una ensalada con las verduras, limón y sal. Sirve todo junto.'],
  'a-platano': [COOK_P, 'Corta el plátano maduro en rodajas y dóralo en sartén antiadherente con una gota de aceite, 3 min por lado.', 'Acompaña con la ensalada de verduras y limón.'],
  'a-pasta': ['Cuece la pasta en agua con sal según el paquete y escúrrela.', COOK_P + ' Córtalo en trozos.', 'Saltea las verduras con el aceite 4 min, une la pasta y {P} y mezcla a fuego bajo 1 min.'],
  'a-corrientazo': ['Pide el corrientazo con {P} a la plancha o asado (evita el frito).', 'Pide arroz y fríjoles en porción normal y ensalada extra; la sopa y el jugo con azúcar déjalos fuera.', 'Compara con las cantidades de la comida: si el plato viene más grande, deja parte del arroz.'],
  'a-higado': ['Corta el hígado en tiras y sazónalo con sal, pimienta y ajo; déjalo reposar 10 min.', 'Sofríe la cebolla en tiras con el aceite a fuego medio hasta que ablande.', 'Agrega el hígado y cocínalo 3-4 min por lado, bien cocido pero sin pasarlo (se endurece).', 'Sirve con el arroz y las verduras al vapor o salteadas.'],
  'a-lentejas': ['Remoja las lentejas 30 min y cuécelas en agua nueva con sal 25-30 min hasta que estén tiernas (en olla a presión ~15 min).', COOK_P, 'Sirve las lentejas sobre el arroz con {P} y las verduras.'],
  'a-lentejas-veg': ['Remoja las lentejas 30 min y cuécelas en agua nueva con sal 25-30 min (olla a presión ~15 min).', 'Sofríe cebolla y tomate con el aceite y mézclalo con las lentejas.', 'Sirve con arroz y las verduras.'],
  'c-bowl': ['Recalienta el arroz.', COOK_P, 'Saltea las verduras con el aceite y sal 4-5 min.', 'Arma el bowl con arroz, verduras y {P}.'],
  'c-papa': ['Corta la papa en cubos, mézclala con una gota de aceite y sal y hornéala a 200 °C 30 min (o hiérvela 15-20 min).', COOK_P, 'Sirve con la ensalada de verduras y limón.'],
  'c-salteado': ['Corta {P} en tiras o cubos pequeños y las verduras en trozos finos.', 'Calienta el aceite a fuego alto y saltea {P} 4-5 min hasta que esté bien cocido.', 'Agrega las verduras 3 min más con sal, ajo y un chorrito de salsa de soya si quieres.', 'Sirve sobre el arroz recién calentado.'],
  'c-tortilla': ['Bate los huevos con sal y pimienta.', 'Cocina la papa en cubos pequeños (hervida o en microondas) y saltea las verduras 3 min.', 'Vierte los huevos sobre la papa y las verduras en sartén con el aceite; tapa y cocina a fuego bajo 5-6 min hasta cuajar, voltea y 1 min más.'],
  'c-atun': ['Escurre el atún y mézclalo con limón, sal y pimienta.', 'Calienta el arroz y arma la ensalada con las verduras.', 'Sirve el atún sobre el arroz con la ensalada.'],
  'c-zuquini': ['Corta el zuquini en medias lunas y {P} en trozos pequeños.', 'Saltea {P} con el aceite a fuego alto hasta que esté bien cocido (hígado/corazón 4-5 min).', 'Agrega el zuquini 4 min más con sal y ajo; sirve con el arroz.'],
  's-yogur': ['Pon el yogur griego en un bowl, agrega el banano en rodajas y el maní picado. Listo.'],
  's-batido': ['Licúa la leche, el banano y la whey 30 segundos.', 'Añade el maní y licúa 10 segundos más. Tómalo frío.'],
  's-huevos': ['Cocina los huevos en agua hirviendo 10 min, enfríalos y pélalos.', 'Cómelos con la fruta. Puedes dejarlos listos en la nevera hasta 4 días.'],
  's-atun': ['Escurre el atún y mézclalo con limón y sal.', 'Asa la arepa y rellénala con el atún.'],
  's-sandwich': [COOK_P, 'Desmenúzalo con un tenedor y mézclalo con sal y un poco de limón.', 'Tuesta el pan y arma el sándwich con {P} desmechado.'],
  'd-pericos': ['Pica tomate y cebolla (las verduras) y sofríelos 2 min con un poco de aceite y sal.', 'Agrega los huevos batidos y revuelve a fuego medio hasta que cuajen.', 'Asa la arepa y sirve con el banano.'],
  'd-pancakes': ['Licúa o tritura la avena y mézclala con la whey, el huevo y medio banano hasta tener una masa espesa.', 'Cocina porciones en sartén antiadherente con una gota de aceite, 2 min por lado.', 'Sirve con el resto del banano en rodajas y el maní.'],
  'd-requeson': ['Pon el requesón en un bowl.', 'Agrega la avena, el banano en rodajas y el maní picado.', 'Mezcla y come frío; se puede dejar listo la noche anterior.'],
  'd-omelette': ['Bate los huevos con sal y pimienta.', 'Saltea las verduras 3 min en el aceite, vierte los huevos y cocina tapado a fuego bajo 4 min.', 'Dobla el omelette y sírvelo con el pan tostado.'],
  'd-papa-huevo': ['Cocina la papa en cubos (hervida o microondas) y dórala 4 min con una gota de aceite.', 'Agrega las verduras y después los huevos batidos; revuelve hasta que cuajen.', 'Ajusta con sal y pimienta.'],
  'd-camote': ['Hornea o hierve la batata en trozos hasta que esté tierna (20-25 min), o usa la ya cocida.', 'Cocina los huevos al gusto (fritos o revueltos) en poco aceite.', 'Sirve con el aguacate en láminas, sal y limón.'],
  'd-avena-cocida': ['Cocina la avena con la leche a fuego bajo 4-5 min, moviendo.', 'Retira del fuego, espera 1 min y mezcla la whey (si la pones hirviendo se corta).', 'Sirve con el banano en rodajas y el maní.'],
  'a-albondigas': ['Mezcla {P} (molida o picada fina) con sal, ajo, un poco de cebolla y forma bolitas.', 'Dóralas en sartén o airfryer hasta que estén bien cocidas por dentro (~75 °C).', 'Cocina o recalienta el arroz y saltea las verduras 4 min.', 'Sirve las albóndigas sobre el arroz con las verduras.'],
  'a-guisado': ['Sofríe cebolla y tomate (hogao) con una gota de aceite.', 'Agrega {P} en trozos y la papa en cubos con un poco de agua; tapa y cocina a fuego medio 20-25 min.', 'Suma las verduras los últimos 5 min y ajusta de sal.'],
  'a-bolonesa': ['Cuece la pasta en agua con sal según el paquete y escúrrela.', 'Sofríe cebolla, ajo y las verduras picadas; agrega {P} y cocina hasta que esté bien cocido.', 'Añade tomate triturado, sal y orégano y deja 8 min.', 'Mezcla con la pasta y sirve.'],
  'a-yuca': ['Pela la yuca, córtala en trozos y cuécela 20-25 min hasta que esté tierna.', COOK_P, 'Prepara una ensalada con las verduras, limón y sal. Sirve todo junto.'],
  'a-camote': ['Corta la batata en trozos y hornéala a 200 °C 25-30 min (o hiérvela 15 min).', COOK_P, 'Acompaña con la ensalada de verduras y limón.'],
  'a-sancocho': ['Pon a hervir agua con sal, cebolla y ajo y agrega {P} en trozos; cocina 15 min.', 'Suma la papa y la yuca en trozos y las verduras; cocina 15 min más hasta que todo esté tierno.', 'Sirve caliente. Se recalienta muy bien y se puede congelar.'],
  'a-frijoles': ['Calienta los fríjoles ya cocidos con un poco de agua y cebolla.', COOK_P, 'Sirve sobre el arroz con {P}, las verduras y el aguacate en láminas.'],
  'a-pescado': ['Sazona el pescado con sal, ajo y limón.', 'Hornéalo a 200 °C 12-15 min (o a la plancha 3-4 min por lado) hasta que se desmenuce.', 'Cuece la papa y saltea las verduras 4 min. Sirve todo junto.'],
  'a-burger': ['Mezcla {P} con sal, ajo, pimienta y un poco de cebolla rallada; forma una hamburguesa gruesa.', 'Cocínala en sartén o airfryer 4-5 min por lado hasta que esté bien cocida por dentro.', 'Hornea o hierve la papa en bastones. Tuesta el pan.', 'Arma la hamburguesa con lechuga, tomate y las verduras. Es tu antojo de hamburguesa en versión fit.'],
  'a-wok': ['Corta {P} en tiras finas y las verduras en trozos pequeños.', 'Saltea {P} a fuego alto con el aceite 4-5 min hasta que esté bien cocido.', 'Agrega las verduras 3 min con ajo, jengibre y un chorrito de salsa de soya.', 'Sirve sobre el arroz recién calentado.'],
  'c-pasta': ['Cuece la pasta según el paquete y escúrrela.', COOK_P + ' Córtalo en trozos.', 'Saltea las verduras con el aceite 4 min, une la pasta y {P} y mezcla a fuego bajo 1 min.'],
  'c-sopa': ['Hierve {P} en trozos con sal, ajo y cebolla 15 min.', 'Agrega la papa en cubos y las verduras y cocina 15 min más.', 'Sirve caliente con limón. Rinde para varios días.'],
  'c-camote': ['Hornea la batata en trozos a 200 °C 25-30 min (o usa la ya cocida y recaliéntala).', COOK_P, 'Sirve con la ensalada de verduras y limón.'],
  'c-arepa': ['Cocina {P}, desmenúzalo y mézclalo con sal, limón y un poco de cebolla.', 'Asa la arepa y ábrela por la mitad.', 'Rellena con {P}, las verduras picadas y el aguacate.'],
  'c-pescado': ['Sazona el pescado con sal, ajo y limón.', 'Cocínalo a la plancha 3-4 min por lado hasta que se desmenuce.', 'Sirve con la papa cocida y la ensalada de verduras.'],
  's-requeson': ['Pon el requesón en un bowl, agrega el banano en rodajas y el maní picado. Listo.'],
  's-arepa-huevo': ['Cocina los huevos al gusto con una gota de aceite.', 'Asa la arepa, ábrela y rellénala con el huevo.'],
  's-avena-whey': ['Licúa la avena con la leche y la whey 20 segundos.', 'Tómala fría; si quieres, déjala 10 min para que espese.'],
  's-yogur-avena': ['Mezcla el yogur con la avena.', 'Agrega el banano en rodajas y el maní picado.'],
  's-pan-atun': ['Escurre el atún y mézclalo con limón, sal y pimienta.', 'Tuesta el pan y arma el sándwich.'],
};
/** Comidas genéricas de respaldo: ahora con nombre y pasos concretos (tiempos, punto, orden) en vez de texto vago. */
const GEN = {
  'huevo|avena': ['Tortitas de avena y huevo', ['Bate los huevos en un bowl con la avena, una pizca de sal y canela (opcional) hasta tener una mezcla espesa. Déjala reposar 2 min.', 'Calienta una sartén antiadherente a fuego medio con una gota de aceite.', 'Vierte la mezcla en 2-3 tortitas y cocina 2-3 min por lado, hasta que doren y se despeguen solas.', 'Sírvelas con la fruta o el maní. Listo en 8 min.']],
  'huevo|arepa': ['Huevos revueltos con arepa', ['Calienta la arepa en sartén o tostadora 3 min por lado hasta que dore.', COOK.huevo, 'Abre la arepa y rellénala con los huevos, o sírvelos al lado.']],
  'huevo|pan': ['Tostadas con huevo', ['Tuesta el pan 2 min.', COOK.huevo, 'Sirve los huevos sobre las tostadas.']],
  'huevo|banano': ['Huevos duros con banano', ['Cuece los huevos 10 min en agua hirviendo, enfríalos y pélalos (puedes dejar varios listos para 4 días).', 'Come los huevos con el banano. Sin cocinar nada más.']],
  'huevo|arroz': ['Arroz con huevo', ['Calienta el arroz ya cocido en sartén con un chorrito de agua, 2 min.', COOK.huevo, 'Sirve el huevo sobre el arroz con sal y pimienta.']],
  'huevo|papa': ['Papa salteada con huevo', ['Corta la papa cocida en cubos y dórala en sartén con una gota de aceite 5 min.', 'Agrega los huevos batidos y revuelve 2 min hasta que cuajen.']],
  'huevo|platano': ['Huevos con plátano maduro', ['Corta el plátano en rodajas y dóralo en sartén antiadherente 3 min por lado.', COOK.huevo, 'Sirve los huevos con el plátano al lado.']],
  'huevo|pasta': ['Pasta con huevo y ajo', ['Calienta la pasta ya cocida en sartén con una gota de aceite y ajo 2 min.', 'Agrega los huevos batidos y revuelve 2 min a fuego bajo hasta que cuajen.']],
  'huevo|camote': ['Batata con huevos', ['Calienta la batata cocida en microondas 2 min (o dórala en sartén 5 min).', COOK.huevo, 'Sirve los huevos sobre la batata.']],
  'huevo|yuca': ['Yuca con huevos', ['Calienta la yuca cocida en sartén con una gota de aceite hasta que dore, 5 min.', COOK.huevo, 'Sirve junto.']],
  'yogur|avena': ['Yogur griego con avena', ['Pon el yogur en un bowl y mezcla la avena.', 'Déjalo 2 min (la avena se ablanda) y agrega la fruta o el maní. Sin cocinar.']],
  'yogur|banano': ['Yogur griego con banano', ['Pon el yogur en un bowl y agrega el banano en rodajas.', 'Termina con el maní picado. Listo en 1 min.']],
  'whey|avena': ['Avena cocida con whey', ['Pon la avena con agua o leche en un bowl: 2 min en microondas, moviendo a la mitad (o 4 min en olla a fuego bajo).', 'Espera 1 min a que baje la temperatura y mezcla la whey; si la pones hirviendo se corta.', 'Agrega la fruta o el maní.']],
  'whey|banano': ['Batido de whey con banano', ['Licúa la whey con el banano y agua o leche fría 20 segundos.', 'Tómalo al momento. Listo en 2 min.']],
  'atun|arepa': ['Arepa con atún', ['Calienta la arepa 3 min por lado hasta que dore y ábrela.', COOK.atun, 'Rellena la arepa con el atún.']],
  'atun|pan': ['Pan integral con atún', [COOK.atun, 'Tuesta el pan 2 min y arma el sándwich.']],
  'atun|arroz': ['Arroz con atún', ['Calienta el arroz ya cocido 2 min.', COOK.atun, 'Sirve el atún sobre el arroz.']],
  'atun|papa': ['Papa con atún', ['Calienta la papa cocida 2 min (microondas) y pártela en trozos.', COOK.atun, 'Mezcla o sirve junto.']],
  'atun|pasta': ['Pasta con atún', ['Calienta la pasta ya cocida en sartén con una gota de aceite y ajo 2 min.', COOK.atun, 'Mezcla todo fuera del fuego.']],
  'atun|platano': ['Atún con plátano maduro', ['Corta el plátano en rodajas y dóralo 3 min por lado en sartén antiadherente.', COOK.atun, 'Sirve junto.']],
  'atun|camote': ['Atún con batata', ['Calienta la batata cocida 2 min.', COOK.atun, 'Sirve el atún sobre la batata.']],
  'atun|yuca': ['Atún con yuca', ['Calienta la yuca cocida 3 min.', COOK.atun, 'Sirve junto.']],
};
/** Cómo dejar lista cada fuente de carbohidrato (solo para comidas con proteína del pool). */
const CARB_HOW = {
  arroz: 'Calienta el arroz ya cocido 2 min en microondas (o en sartén con un chorrito de agua).',
  papa: 'Calienta la papa ya cocida 2 min, o córtala en cubos y dórala en sartén 5 min con una gota de aceite.',
  platano: 'Corta el plátano maduro en rodajas y dóralo en sartén antiadherente 3 min por lado.',
  pasta: 'Calienta la pasta ya cocida 1 min con un chorrito de agua (si va a cocinarla: 8-10 min en agua con sal).',
  arepa: 'Calienta la arepa en sartén o tostadora 3 min por lado hasta que dore.',
  avena: 'Cocina la avena con agua: 2 min en microondas, moviendo a la mitad.',
  pan: 'Tuesta el pan 2 min.',
  banano: 'Pela el banano y córtalo en rodajas.',
  camote: 'Calienta la batata cocida 2 min (o hornéala en cubos a 200 °C 25 min).',
  yuca: 'Calienta la yuca ya cocida 3 min (o dórala en sartén 5 min).',
};
const genName = (pf, c) => (pf && GEN[pf + '|' + c]) ? GEN[pf + '|' + c][0] : null;
/** Receta de las comidas genéricas de respaldo (sin plantilla propia). */
const genericSteps = (tpl, pf) => {
  const c = tpl.c, veg = tpl.fixed.some(([id]) => id === 'verduras'), g = GEN[pf + '|' + c];
  if (g) return g[1];
  return [CARB_HOW[c] || `Deja lista la ${FOODS[c].s}.`, COOK_P, veg ? 'Saltea las verduras 4 min con el aceite, sal y ajo.' : (tpl.fat === 'mani' ? 'Pica el maní y espolvoréalo por encima.' : 'Sírvelo con limón y sal.'), 'Arma el plato: ' + FOODS[c].s + ', ' + (veg ? 'verduras y ' : '') + '{P} encima.'];
};
const TIMES = { 3: ['8:00', '13:00', '19:30'], 4: ['8:00', '13:00', '16:30', '19:30'], 5: ['7:30', '10:30', '13:00', '16:30', '19:30'], 6: ['7:00', '9:30', '12:30', '15:30', '18:30', '21:00'] };
const SLOTS = { 3: [['desayuno', .27], ['almuerzo', .38], ['cena', .35]], 4: [['desayuno', .25], ['almuerzo', .33], ['snack', .12], ['cena', .30]], 5: [['desayuno', .22], ['snack', .12], ['almuerzo', .30], ['snack', .10], ['cena', .26]], 6: [['desayuno', .20], ['snack', .10], ['almuerzo', .25], ['snack', .12], ['cena', .23], ['snack', .10]] };
/** Reparto profesional por comida: devuelve [slot, fracción de kcal/carbos/grasa, fracción de proteína].
 *  Proteína: mitad por igual entre comidas y mitad según las kcal (≈ 25-40 g por toma, estimula la síntesis muscular).
 *  Definición: algo más de calorías y proteína en el almuerzo/cena (saciedad) y snack ligero. Volumen: snacks más grandes. */
export function slotPlan(meals, goal = 'maint') {
  const base = SLOTS[meals] || SLOTS[3], n = base.length;
  const adj = { cut: { snack: .85, cena: 1.06, almuerzo: 1.04, desayuno: 1 }, bulk: { snack: 1.2, cena: 1, almuerzo: 1, desayuno: 1 }, maint: {} }[goal] || {};
  const kc = base.map(([sl, f]) => f * (adj[sl] || 1)), sk = kc.reduce((a, b) => a + b, 0);
  const pw = base.map(([sl], i) => 0.5 * (kc[i] / sk) + 0.5 / n * (goal === 'cut' && sl === 'cena' ? 1.1 : 1)), sp = pw.reduce((a, b) => a + b, 0);
  return base.map(([sl], i) => [sl, kc[i] / sk, pw[i] / sp]);
}
const OPT2FOODS = { pollo: ['muslo', 'pechuga'], molida: ['molida'], res: ['res'], cerdo: ['cerdo'], pescado: ['pescado'], atun: ['atun'], huevo: ['huevo'], visceras: ['higado', 'corazon'], legumbres: ['lenteja', 'frijol'] };

/** Pool de proteínas según gustos, presupuesto y restricciones. Devuelve { pool, excluded, added }. */
export function proteinPool(prefs = {}) {
  const maxTier = { economico: 1, medio: 2, libre: 3 }[prefs.budget] || 2, veg = (prefs.restrict || []).includes('vegetariano');
  const chosen = (prefs.proteins || []).flatMap(o => OPT2FOODS[o] || []);
  const exl = [...(prefs.excluded || []), ...derivedExcluded(prefs)]; let want = chosen.filter(id => !(veg && MEAT.includes(id)) && !exl.includes(id));
  const ok = want.filter(id => FOODS[id].tier <= maxTier), excluded = want.filter(id => FOODS[id].tier > maxTier);
  let pool = [...ok], added = [];
  const cheap = veg ? ['huevo', 'lenteja', 'frijol'] : ['muslo', 'huevo', 'corazon', 'lenteja', 'higado'];
  for (const id of cheap) { if (pool.length >= 3) break; if (!pool.includes(id) && FOODS[id].tier <= maxTier && !(veg && MEAT.includes(id)) && !exl.includes(id)) { pool.push(id); added.push(id); } }
  pool.sort((a, b) => FOODS[a].tier - FOODS[b].tier);
  return { pool, excluded, added };
}

function solve(tpl, pFood, cFood, T, pool) {
  const P = FOODS[pFood], C = FOODS[cFood];
  const fixed = tpl.fixed.map(([id, g]) => [id, g]);
  const fx = fixed.reduce((a, [id, g]) => { const m = m100(FOODS[id], g); return { p: a.p + m.p, c: a.c + m.c, f: a.f + m.f }; }, { p: 0, c: 0, f: 0 });
  const rp = T.p - fx.p, rc = T.c - fx.c, a = P.p / 100, b = C.p / 100, c1 = P.c / 100, d = C.c / 100, det = a * d - b * c1;
  let gP, gC;
  if (Math.abs(det) > 1e-6) { gP = (rp * d - b * rc) / det; gC = (a * rc - c1 * rp) / det; } else { gP = rp / a; gC = rc / d; }
  if (gP < 0) { gP = 0; gC = rc / d; } if (gC < 0) { gC = 0; gP = rp / a; }
  const cap = { prot: 320, supp: 60, dairy: 400 };
  gP = Math.max(P.unit ? 50 : 20, Math.min(cap[P.kind] || 320, gP)); gC = Math.max(0, Math.min(cFood === 'avena' ? 120 : 420, gC));
  const rnd = (food, g) => food.unit ? Math.max(1, Math.round(g / food.unit)) * food.unit : food.kind === 'supp' ? Math.round(g / 5) * 5 : Math.round(g / 5) * 5;
  const items = [{ id: pFood, g: rnd(P, gP) }];
  if (gC >= 5) items.push({ id: cFood, g: rnd(C, gC) });
  fixed.forEach(([id, g]) => items.push({ id, g }));
  let tot = items.reduce((a, it) => { const m = m100(FOODS[it.id], it.g); return { k: a.k + m.k, p: a.p + m.p, c: a.c + m.c, f: a.f + m.f }; }, { k: 0, p: 0, c: 0, f: 0 });
  if (tpl.fat && T.f - tot.f > 3) {
    const fd = FOODS[tpl.fat], g = Math.min(fd.cap || 15, Math.round((T.f - tot.f) / (fd.f / 100) / 5) * 5);
    if (g >= 5) { items.push({ id: tpl.fat, g }); const m = m100(fd, g); tot = { k: tot.k + m.k, p: tot.p + m.p, c: tot.c + m.c, f: tot.f + m.f }; }
  }
  return { items, tot };
}
const label = it => { const f = FOODS[it.id]; return f.unit ? `${it.g / f.unit} ${it.g / f.unit === 1 ? 'huevo' : 'huevos'} (${it.g} g)` : `${it.g} g ${f.n.toLowerCase().replace(' (polvo)', '').replace(' (seca)', '').replace(' (lata)', '')}`; };

/* ---------- v34: estilos de dieta ----------
 * Estructura inspirada en rutinas públicas de creadores fitness (CBum, Jesse James West, Anatoly, Nippard/Sulek). NO se copian sus gramos:
 * se toman las proporciones de macros, el número de comidas y qué tanto repiten la comida, y se escalan a TU peso, kcal y objetivo. */
const CLASSIC = ['d-oats', 'd-duros', 'd-calentado', 'd-revueltos', 'd-papa-huevo', 'a-bowl', 'a-papa', 'a-albondigas', 'c-bowl', 'c-papa', 'c-tortilla', 's-batido', 's-yogur', 's-huevos', 's-sandwich'];
const PROTEIN = ['d-oats', 'd-pancakes', 'd-yogur', 'd-omelette', 'd-avena-cocida', 'a-bowl', 'a-wok', 'a-bolonesa', 'a-burger', 'c-bowl', 'c-salteado', 'c-atun', 'c-pescado', 's-batido', 's-yogur', 's-requeson', 's-avena-whey', 's-atun', 's-pan-atun'];
const FARM = ['d-requeson', 'd-calentado', 'd-papa-huevo', 'd-duros', 'd-pericos', 'a-guisado', 'a-sancocho', 'a-papa', 'a-yuca', 'a-frijoles', 'c-tortilla', 'c-papa', 'c-sopa', 's-requeson', 's-huevos', 's-yogur-avena', 's-arepa-huevo'];
export const DIET_STYLES = {
  balanced: { n: '⚖️ Equilibrado', d: 'Reparto estándar para tu objetivo: variado y fácil de seguir.', meals: '3-5', rep: 99 },
  classic: { n: '🏆 Classic (estilo CBum)', d: 'Pocos alimentos simples que se repiten, proteína alta y carbohidratos para rendir; en definición, grasa baja. Comida «aburrida» pero que funciona.', meals: '4-6', rep: 1, flavors: false, prefer: CLASSIC,
    pct: { cut: [.36, .48, .16], maint: [.30, .45, .25], bulk: [.26, .45, .29] } },
  protein: { n: '💪 Alto en proteína (estilo Jesse James West)', d: 'Seis tomas con mucha proteína (≈40 % de las kcal): batidos, avena, bowls y snacks proteicos, con margen para comer algo que te guste.', meals: '5-6', rep: 4, prefer: PROTEIN,
    pct: { cut: [.42, .38, .20], maint: [.40, .40, .20], bulk: [.35, .45, .20] } },
  farm: { n: '🌾 Granja y fuerza (estilo Anatoly)', d: 'Comida simple de granja: huevo, requesón, carne, papa, yuca y avena; muchas comidas pequeñas con proteína en cada una.', meals: '5-6', rep: 3, prefer: FARM,
    pct: { cut: [.34, .42, .24], maint: [.30, .45, .25], bulk: [.27, .48, .25] } },
  flex: { n: '🎲 Flexible (estilo Nippard/Sulek)', d: 'Máxima variedad y pocas reglas: proteína suficiente en cada comida y el resto libre. Ideal si te aburres fácil.', meals: '3-4', rep: 99,
    pct: { cut: [.34, .40, .26], maint: [.28, .45, .27], bulk: [.25, .48, .27] } },
  /* v34: más estilos. Mismo formato: pct = [proteína, carbohidratos, grasa] por objetivo; los pisos por kg de styleTarget() siguen mandando. */
  highcarb: { n: '⚡ Alto en carbohidratos (rendimiento)', d: 'Más arroz, papa, avena y fruta alrededor del entreno y grasa baja: para quien entrena fuerte, suda mucho o le cuesta subir de peso.', meals: '4-5', rep: 4,
    pct: { cut: [.34, .50, .16], maint: [.25, .55, .20], bulk: [.22, .58, .20] } },
  lowcarb: { n: '🥑 Bajo en carbohidratos', d: 'Menos harinas y más proteína, huevo, aguacate y verduras; los carbohidratos que quedan van antes y después de entrenar. Útil si los carbohidratos te dan hambre o sueño.', meals: '3-4', rep: 4, prefer: ['d-omelette', 'd-revueltos', 'd-duros', 'a-wok', 'c-salteado', 'c-atun', 'c-pescado', 's-huevos', 's-requeson', 's-atun'],
    pct: { cut: [.40, .24, .36], maint: [.32, .28, .40], bulk: [.28, .34, .38] } },
  medit: { n: '🫒 Mediterráneo', d: 'Pescado y atún varias veces por semana, legumbres, verduras, fruta y grasas buenas (aceite de oliva, aguacate, maní). Saciante y fácil de sostener a largo plazo.', meals: '3-4', rep: 5, prefer: ['d-yogur', 'd-oats', 'a-bowl', 'a-frijoles', 'c-pescado', 'c-atun', 'c-salteado', 's-yogur', 's-atun'],
    pct: { cut: [.34, .36, .30], maint: [.26, .44, .30], bulk: [.22, .48, .30] } },
  budget: { n: '💸 Económico (rinde más)', d: 'Huevo, fríjoles, lentejas, arroz, papa, avena y pollo en presentaciones baratas; recetas que se repiten para comprar en cantidad y no botar comida.', meals: '3-4', rep: 2, prefer: ['d-calentado', 'd-papa-huevo', 'd-duros', 'd-avena-cocida', 'a-frijoles', 'a-guisado', 'a-papa', 'c-tortilla', 'c-sopa', 's-huevos', 's-arepa-huevo'],
    pct: { cut: [.32, .46, .22], maint: [.26, .50, .24], bulk: [.23, .53, .24] } },
};
/** Macros del día según el estilo: kcal fijas, proteína y grasa por % (con pisos por kg) y carbohidratos = lo que queda (así siempre cuadra con las kcal). */
export function styleTarget(t, style, goal = 'maint', kg = 0) {
  const st = DIET_STYLES[style], kcal = t.kcal; let p = t.p, f = t.f;
  if (st?.pct) { const x = st.pct[goal] || st.pct.maint; p = x[0] * kcal / 4; f = x[2] * kcal / 9; }
  if (kg > 30) { p = Math.min(Math.max(p, 1.6 * kg), 2.8 * kg); f = Math.max(f, 0.6 * kg); }
  p = Math.round(p); f = Math.round(f);
  return { kcal, p, f, c: Math.max(0, Math.round((kcal - 4 * p - 9 * f) / 4)) };
}
/** Toques/salsas gratis (~10 kcal) para que la misma proteína no sepa igual todos los días. [texto, lleva lácteo] */
const FLAVORS = [['hogao criollo (tomate y cebolla sofritos)', 0], ['chimichurri (perejil, ajo, limón y orégano)', 0], ['salsa BBQ casera (tomate, ajo, pimentón y vinagre)', 0], ['pico de gallo con limón', 0], ['salsa de yogur con limón y ajo', 1], ['ají criollo (cilantro, cebolla y ají)', 0], ['soya baja en sodio con jengibre', 0], ['limón, pimienta y orégano', 0]];

/* ---------- v34: comidas fuera del plan (antojos, restaurante, fiesta). Valores aproximados por unidad; se afinan con foto/IA ---------- */
export const OFFLIB = [
  ['burger', '🍔', 'Hamburguesa con papas (combo)', 'combo', 900, 35, 85, 48], ['burger1', '🍔', 'Hamburguesa sola', 'unidad', 550, 28, 40, 30],
  ['pizza', '🍕', 'Pizza', 'porción', 285, 12, 33, 11], ['perro', '🌭', 'Perro caliente', 'unidad', 450, 16, 36, 26],
  ['salchipapa', '🍟', 'Salchipapa', 'plato', 1000, 28, 90, 58], ['empanada', '🥟', 'Empanada', 'unidad', 230, 7, 22, 13],
  ['pollofrito', '🍗', 'Pollo frito', 'presa', 300, 22, 10, 19], ['bandeja', '🥘', 'Bandeja paisa', 'plato', 1500, 70, 120, 80],
  ['corrientazo', '🍛', 'Corrientazo completo', 'plato', 850, 40, 100, 28], ['arepaqueso', '🫓', 'Arepa con queso', 'unidad', 330, 12, 38, 15],
  ['bunuelo', '🥯', 'Buñuelo / pandebono', 'unidad', 190, 5, 18, 11], ['pastarest', '🍝', 'Pasta de restaurante', 'plato', 750, 25, 95, 28],
  ['tacos', '🌮', 'Tacos', '2 unidades', 480, 22, 45, 24], ['sushi', '🍣', 'Sushi', '8 piezas', 380, 15, 65, 6],
  ['helado', '🍦', 'Helado', 'copa', 280, 5, 34, 14], ['postre', '🍰', 'Postre / torta', 'porción', 380, 5, 50, 18],
  ['chocolate', '🍫', 'Chocolatina', 'unidad', 230, 3, 26, 13], ['gaseosa', '🥤', 'Gaseosa', 'vaso', 140, 0, 35, 0],
  ['cerveza', '🍺', 'Cerveza', 'unidad', 150, 1, 13, 0], ['licor', '🥃', 'Trago (licor)', 'trago', 100, 0, 0, 0],
];
export const offItem = id => { const o = OFFLIB.find(x => x[0] === id); return o ? { id: o[0], ic: o[1], n: o[2], unit: o[3], k: o[4], p: o[5], c: o[6], f: o[7] } : null; };

/** Menú de 7 días. target = {kcal,p,c,f} base; seed rota las variantes. */
export function generateMenu(target, prefs = {}, seed = 0, opts = {}) {
  const COUNT = opts.count || 7, blockOf = opts.blockOf || (d => (d < 3 ? 0 : 1)); // blockOf: qué días comparten receta (se cocina una vez)
  const meals = [3, 4, 5, 6].includes(+prefs.meals) ? +prefs.meals : 3, slots = slotPlan(meals, opts.goal), { pool, excluded, added } = proteinPool(prefs);
  const ST = DIET_STYLES[prefs.dietStyle] || DIET_STYLES.balanced, T0 = styleTarget(target, prefs.dietStyle, opts.goal, opts.kg), last = {}, lastBi = {};
  const rs = prefs.restrict || [], noDairy = rs.includes('lacteos') || false, noGluten = rs.includes('gluten'), whey = (prefs.supps || []).includes('whey');
  const eggOK = (prefs.proteins || []).includes('huevo') || !(prefs.proteins || []).length, atunOK = (prefs.proteins || []).includes('atun');
  const fridge = prefs.fridge || 'mixto', cookMax = { rapido: 15, medio: 30, largo: 999 }[prefs.cook] || 999, batch = prefs.style === 'batch';
  const veg = rs.includes('vegetariano'), ex = [...(prefs.excluded || []), ...derivedExcluded(prefs)]; // ex: alimentos que la persona quitó en «Elige tus alimentos»
  const maxTier = { economico: 1, medio: 2, libre: 3 }[prefs.budget] || 2;
  // Pool genérico: sin huevo/hígado/legumbres como proteína principal (cantidades poco realistas); solo si la plantilla lo pide o no hay otra.
  const poolFor = t => { const f = (list) => list.filter(id => (!t.p.only || t.p.only.includes(id)) && !(t.p.not || []).includes(id)); const base = f(pool.filter(id => !['huevo', 'higado', 'lenteja', 'frijol'].includes(id) || (t.p.only || []).includes(id))); return base.length || t.p.only ? base : f(pool); };
  const allow = t => {
    if (t.tags.includes('dairy') && noDairy) return false; if (t.tags.includes('gluten') && noGluten) return false;
    if (t.tags.includes('whey') && !whey) return false; if (t.tags.includes('egg') && !eggOK) return false;
    if (t.needs === 'eatsout' && prefs.eatsout !== 'si') return false; if (t.needs === 'atun' && !atunOK) return false;
    if (t.needs === 'legumbres' && !(prefs.proteins || []).includes('legumbres')) return false; if (t.needs === 'veg' && !veg) return false;
    if (t.p.food && ex.includes(t.p.food)) return false; if (ex.includes(t.c)) return false;
    if (t.p.food && FOODS[t.p.food].tier > maxTier) return false; // v36: la proteína fija (yogur, requesón, atún, whey) también respeta el presupuesto if (t.fixed.some(([id]) => ex.includes(id) && id !== 'verduras')) return false;
    if (t.p.pool && !poolFor(t).length) return false;
    return true;
  };
  // Respaldo: si las exclusiones dejan una comida sin plantillas, se arma una con los carbohidratos/proteínas que SÍ acepta (nunca se descarta una comida).
  const carbOK = Object.keys(FOODS).filter(id => FOODS[id].kind === 'carb' && !ex.includes(id) && !(noGluten && ['pan', 'pasta'].includes(id)));
  const CPREF = { desayuno: ['avena', 'arepa', 'pan', 'banano', 'arroz', 'papa', 'platano', 'pasta'], snack: ['banano', 'arepa', 'pan', 'avena', 'platano', 'papa', 'arroz', 'pasta'], almuerzo: ['arroz', 'papa', 'platano', 'pasta', 'arepa', 'yuca', 'camote'] };
  CPREF.cena = CPREF.almuerzo;
  const fatOK = ['aceite', 'mani', 'aguacate'].filter(id => !ex.includes(id));
  const lightP = ['huevo', 'yogur', 'whey', 'atun'].filter(id => !ex.includes(id) && !(id === 'huevo' && !eggOK) && !((id === 'yogur' || id === 'whey') && noDairy) && !(id === 'whey' && !whey) && !(id === 'atun' && !atunOK) && !(veg && id === 'atun'));
  const generic = slot => {
    const cs = (CPREF[slot] || CPREF.almuerzo).filter(id => carbOK.includes(id)); if (!cs.length) cs.push(carbOK[0] || 'arroz');
    const light = slot === 'desayuno' || slot === 'snack', out = [];
    const COMPAT = { huevo: null, atun: ['arepa', 'pan', 'arroz', 'papa', 'pasta', 'platano', 'camote', 'yuca'], yogur: ['avena', 'banano'], whey: ['avena', 'banano'] };
    cs.slice(0, 3).forEach((c, i) => {
      const okP = light ? lightP.filter(p => !COMPAT[p] || COMPAT[p].includes(c)) : [], pf = okP.length ? okP[i % okP.length] : null, tp = FOODS[c].s;
      out.push({ id: `g-${slot}-${c}${pf ? '-' + pf : ''}`, slot, generic: true, name: pf ? (genName(pf, c) || `${FOODS[pf].s.charAt(0).toUpperCase() + FOODS[pf].s.slice(1)} con ${tp}`) : `{P} con ${tp}${light ? '' : ' y verduras'}`, prep: 'nevera', mins: pf === 'huevo' && c === 'avena' ? 8 : 5,
        p: pf ? { food: pf } : { pool: true, not: ['huevo', 'higado', 'lenteja', 'frijol'] }, c, fixed: light ? [] : [['verduras', 150]], fat: fatOK[0] || null, tags: [] });
    });
    return out;
  };
  const pick = slot => {
    let list = TPL.filter(t => t.slot === slot && allow(t));
    const step = (fn) => { const l = list.filter(fn); if (l.length) list = l; };
    step(t => t.prep === 'fuera' || t.mins <= cookMax || t.prep === 'nevera');
    if (ST.prefer) { const pf = list.filter(t => ST.prefer.includes(t.id)); if (pf.length >= 2) list = pf; } // el estilo elige sus comidas típicas si hay al menos 2
    if (list.length < 2) list = [...list, ...generic(slot).filter(g => allow(g))]; // sin plantillas (o solo una): completa con comidas genéricas válidas
    if ((fridge === 'si') && (slot === 'desayuno' || slot === 'cena' || slot === 'snack')) step(t => t.prep === 'nevera');
    else if (fridge === 'no') step(t => t.prep !== 'nevera');
    // v36: preguntas prácticas. Se aplican como filtros SUAVES (step): si dejarían la comida sin opciones, se ignoran.
    if (slot === 'desayuno') {
      if (prefs.bfast === 'frio') step(t => COLD.has(t.id));
      else if (prefs.bfast === 'noche') step(t => t.prep === 'nevera');
      else if (prefs.bfast === 'caliente') step(t => t.prep === 'cocinar' || t.prep === 'rapido');
      else if (prefs.bfast === 'rapido') step(t => t.mins <= 3 || COLD.has(t.id));
    }
    if (slot === 'almuerzo') {
      if (prefs.lunch === 'fuera') { const out = TPL.filter(t => t.slot === slot && t.prep === 'fuera' && allow({ ...t, needs: '' })); if (out.length) list = [...out, ...list.filter(t => t.prep !== 'fuera')].slice(0, Math.max(2, out.length + 1)); }
      else if (prefs.lunch === 'tupper') { step(t => t.prep === 'nevera'); if (prefs.micro === 'no') step(t => COLD.has(t.id)); }
    }
    return list;
  };
  const days = [];
  for (let d = 0; d < COUNT; d++) {
    const dayMeals = slots.map(([slot, fr, pfr], si) => {
      const list = pick(slot); if (!list.length) return null;
      const blocked = (fridge === 'si' && ['desayuno', 'cena', 'snack'].includes(slot)) || (batch && slot !== 'snack'), bi = blocked ? blockOf(d) : d;
      // Rotación: el estilo limita cuántas comidas distintas se usan (rep) y nunca repite la misma comida dos días seguidos si puede evitarlo (salvo la tanda cocinada junta).
      const key = slot + si, ord = list.map((_, i) => list[(i + seed) % list.length]), sub = ord.slice(0, Math.max(1, Math.min(ST.rep || 99, ord.length)));
      let ti = (bi + si) % sub.length; if (sub.length > 1 && !blocked && sub[ti].id === last[key]) ti = (ti + 1) % sub.length;
      const tpl = sub[ti]; last[key] = tpl.id;
      let pf = tpl.p.food;
      if (tpl.p.pool) { const p = poolFor(tpl); pf = p[(bi + seed * 2 + si) % p.length]; }
      const T = { p: T0.p * pfr, c: T0.c * fr, f: T0.f * fr };
      const tpl2 = ex.length ? { ...tpl, fixed: tpl.fixed.filter(([id]) => !ex.includes(id)), fat: ex.includes(tpl.fat) ? null : tpl.fat } : tpl;
      const { items, tot } = solve(tpl2, pf, tpl2.c, T, pool);
      const fl = ST.flavors !== false && tpl.prep !== 'fuera' && (tpl.p.pool || MEAT.includes(pf)) ? FLAVORS.filter(([, dairy]) => !(dairy && noDairy))[(d + si + seed) % FLAVORS.filter(([, dairy]) => !(dairy && noDairy)).length] : null;
      return { flavor: fl ? fl[0] : '', slot, time: (TIMES[slots.length] || [])[si] || '', id: tpl.id, name: (n => n.charAt(0).toUpperCase() + n.slice(1))(tpl.name.replace('{P}', FOODS[pf].s).replace(pf === 'atun' ? / desmechado/ : /^$/, '')), prep: tpl.prep, mins: tpl.mins, steps: vegSteps((RECIPES[tpl.id] || genericSteps(tpl, pf)).filter(x => !(pf === 'atun' && /^Desmen/.test(x))).map(x => (pf === 'atun' ? x.replace(/ desmechado/g, '') : x)).map(x => x.replace(/\{COOK\}/g, cookFor(pf)).replace(/\{P\}/g, FOODS[pf].s)).concat(fl ? [`Toque del día (gratis, ~10 kcal): ${fl[0]}.`] : [])), items: items.map(it => ({ id: it.id, g: it.g, text: label(it) })), k: Math.round(tot.k), p: Math.round(tot.p), c: Math.round(tot.c), f: Math.round(tot.f) };
    }).filter(Boolean);
    days.push(fitDay(dayMeals, T0));
  }
  const notes = [];
  if (prefs.dietStyle && DIET_STYLES[prefs.dietStyle]) notes.push(`Estilo ${DIET_STYLES[prefs.dietStyle].n}: ${DIET_STYLES[prefs.dietStyle].d}`);
  if (excluded.length) notes.push(`Por presupuesto dejé fuera: ${[...new Set(excluded.map(id => FOODS[id].s))].join(', ')}.`);
  if (added.length) notes.push(`Añadí opciones económicas para dar variedad: ${added.map(id => FOODS[id].s).join(', ')}.`);
  // v35: avisos honestos cuando las restricciones no dejan cuadrar la meta (en vez de inflar porciones sin límite).
  const acc = menuAccuracy({ days }, T0), avg = k => days.reduce((a, d) => a + dayTotals(d)[k], 0) / Math.max(1, days.length);
  if (acc && T0.p - avg('p') > 0.1 * T0.p) {
    const tips = [!noDairy && 'yogur griego o requesón en un snack', !whey && !noDairy && 'un batido de whey', 'más proteínas en «Tus alimentos»'].filter(Boolean);
    notes.push(`⚠️ Con las proteínas que elegiste quedas ~${Math.round(T0.p - avg('p'))} g/día por debajo de tu meta de ${T0.p} g (las porciones ya están en su tope). Suma ${tips.join(', o ')}.`);
  }
  if (acc && T0.kcal - avg('k') > 0.05 * T0.kcal) notes.push(`⚠️ Con ${meals} comidas las porciones llegan a su tope y quedas ~${Math.round(T0.kcal - avg('k'))} kcal/día por debajo: sube a ${Math.min(6, meals + 1)} comidas o añade un batido.`);
  return { days, notes, prep: prepPlan(days) };
}
/** Totales de un día y recálculo de una comida tras cambiar gramos. */
export const dayTotals = ms => ms.reduce((a, m) => ({ k: a.k + m.k, p: a.p + m.p, c: a.c + m.c, f: a.f + m.f }), { k: 0, p: 0, c: 0, f: 0 });
const retot = m => { const t = m.items.reduce((a, i) => { const x = m100(FOODS[i.id], i.g); return { k: a.k + x.k, p: a.p + x.p, c: a.c + x.c, f: a.f + x.f }; }, { k: 0, p: 0, c: 0, f: 0 });
  m.k = Math.round(t.k); m.p = Math.round(t.p); m.c = Math.round(t.c); m.f = Math.round(t.f); };
const setG = (it, g) => { const f = FOODS[it.id]; it.g = f.unit ? Math.max(f.unit, Math.round(g / f.unit) * f.unit) : Math.max(5, Math.round(g / 5) * 5); it.text = label(it); };
const PCAP = { prot: 320, supp: 60, dairy: 400 };
/** Tope realista por comida del carbohidrato principal: ~750 kcal de ese alimento (≈575 g de arroz cocido, 700 g de papa) con topes propios
 *  para avena (seca), pan, arepa y banano. Antes el ajuste podía llegar a ~900 g de arroz en un plato. */
const CCAP = { avena: 150, pan: 200, arepa: 300, banano: 360 };
const ccap = id => CCAP[id] ?? Math.min(700, Math.round(750 / (FOODS[id].k / 100) / 5) * 5);
/** Ajuste diario (v35), como un planificador tipo Eat This Much: cuadra el día con la meta en tres pasos repetidos hasta que encaja.
 *  1) Proteína (±5 %): mueve la porción de la proteína principal de cada comida, en proporción a lo que ya aporta (máx. ±40 % por paso).
 *  2) Grasa (±10 %): sube o baja la grasa añadida (aceite, maní, aguacate) sin pasar de su tope; si sobra mucho, la quita.
 *  3) Calorías (±3 %): reparte la diferencia en el carbohidrato principal de cada comida (máx. ±35 % por paso). */
function fitDay(ms, T) {
  if (!ms.length) return ms;
  const grams = () => ms.map(m => m.items.map(i => i.g).join(',')).join('|');
  for (let it = 0; it < 12; it++) {
    const before = grams();
    const dp = T.p ? T.p - dayTotals(ms).p : 0;
    if (Math.abs(dp) > 0.05 * T.p) {
      const src = ms.map(m => [m, m.items.find(i => PCAP[FOODS[i.id].kind] && FOODS[i.id].p >= 8)]).filter(([, i]) => i);
      const pw = src.reduce((a, [, i]) => a + m100(FOODS[i.id], i.g).p, 0) || 1;
      src.forEach(([m, i]) => { const F = FOODS[i.id], share = dp * m100(F, i.g).p / pw, dg = Math.max(-0.4 * i.g, Math.min(0.4 * i.g, share / (F.p / 100)));
        setG(i, Math.min(PCAP[F.kind], i.g + dg)); retot(m); });
    }
    const df = T.f ? T.f - dayTotals(ms).f : 0;
    if (Math.abs(df) > 0.1 * T.f) {
      const src = ms.map(m => [m, m.items.find(i => FOODS[i.id].kind === 'fat')]).filter(([, i]) => i);
      src.forEach(([m, i]) => { const F = FOODS[i.id], g = Math.max(0, Math.min(F.cap || 15, i.g + (df / src.length) / (F.f / 100)));
        if (g < 5) m.items = m.items.filter(x => x !== i); else setG(i, g); retot(m); });
    }
    const dk = T.kcal - dayTotals(ms).k;
    if (Math.abs(dk) > 0.03 * T.kcal) {
      // solo las comidas con margen absorben la diferencia (si una ya llegó a su tope, el resto se reparte entre las demás)
      const room = ms.map(m => [m, m.items.find(i => FOODS[i.id].kind === 'carb' && !FOODS[i.id].unit)]).filter(([, ci]) => ci && (dk > 0 ? ci.g < ccap(ci.id) : ci.g > 10));
      room.forEach(([m, ci]) => {
        const dg = Math.max(-0.35 * ci.g, Math.min(0.35 * ci.g, (dk / room.length) / (FOODS[ci.id].k / 100)));
        ci.g = Math.min(ccap(ci.id), Math.max(10, Math.round((ci.g + dg) / 5) * 5)); ci.text = label(ci); retot(m);
      });
    }
    if (grams() === before) break; // ya cuadra o nada más se puede mover (topes): el menú avisa en sus notas
  }
  return ms;
}
/** Precisión de un menú frente a su meta: desviación media de kcal y proteína y días fuera de tolerancia. */
export function menuAccuracy(menu, T) {
  const ds = menu.days.filter(d => d.length).map(dayTotals); if (!ds.length) return null;
  const rel = (a, b) => (b ? Math.abs(a - b) / b : 0), n = ds.length;
  return { kcal: ds.reduce((a, d) => a + rel(d.k, T.kcal), 0) / n, p: ds.reduce((a, d) => a + rel(d.p, T.p), 0) / n,
    offK: ds.filter(d => rel(d.k, T.kcal) > 0.05).length, offP: ds.filter(d => rel(d.p, T.p) > 0.1).length, days: n };
}
/** Plan de cocina de domingo: recetas "de nevera" distintas de la semana. */
function prepPlan(days) {
  const seen = new Map();
  days.forEach((ms, d) => ms.forEach(m => { if (m.prep === 'nevera') { const key = m.slot + '|' + m.name; if (!seen.has(key)) seen.set(key, { m, days: [] }); seen.get(key).days.push(d); } }));
  const D = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  return [...seen.values()].map(({ m, days }) => `${m.name} → ${days.map(i => D[i]).join(', ')} (${m.slot})`);
}
/** Lista de compras (peso crudo aproximado). */
export function groceries(menu) {
  const tot = {}; // el corrientazo (prep 'fuera') se compra hecho: no va a la lista
  menu.days.forEach(ms => ms.filter(m => m.prep !== 'fuera').forEach(m => m.items.forEach(it => { tot[it.id] = (tot[it.id] || 0) + it.g * (FOODS[it.id].raw || 1); })));
  const veg = tot.verduras; if (veg) { delete tot.verduras; vegSplit(veg).forEach(([n, g]) => { tot[vegId(n)] = g; }); } // zanahoria, brócoli… por separado: se compra cada una
  return Object.entries(tot).map(([id, g]) => {
    const vn = id.startsWith('veg-') ? VEG_MIX.find(([n]) => vegId(n) === id)[0] : null, f = vn ? { ...FOODS.verduras, n: vn } : FOODS[id], rounded = Math.ceil(g / 50) * 50;
    // se compra crudo/seco: «Arroz cocido 350 g» confundía (son 350 g de arroz seco que rinden ~875 g cocido)
    const sn = f.unit ? f.n : f.n.replace(/ cocid[oa]s?$/i, '') + (f.raw < 1 ? ' (en seco)' : '');
    return { id, need: f.unit ? Math.ceil(g / f.unit) : rounded, group: f.kind, n: sn, amount: f.unit ? `${Math.ceil(g / f.unit)} huevos` : rounded >= 1000 ? `${(rounded / 1000).toFixed(rounded % 1000 ? 2 : 0).replace(/0$/, '')} kg` : `${rounded} g`, tier: f.tier };
  }).sort((a, b) => ['prot', 'supp', 'dairy', 'carb', 'veg', 'fat'].indexOf(a.group) - ['prot', 'supp', 'dairy', 'carb', 'veg', 'fat'].indexOf(b.group));
}

/* ---------- v36: precios, costo del menú y dietas por presupuesto ----------
 * Precios de referencia al detal en Colombia (dic-2026, COP) por kg de lo que se COMPRA (arroz, pasta y legumbres en seco;
 * carnes en crudo) y el huevo por unidad. Fuentes: SIPSA-DANE/Corabastos (mayorista) + supermercados (Olímpica, D1, Ara),
 * redondeados al detal. Son estimados: cuando anotas lo que pagaste en la lista de compras, la app usa TU precio. */
export const PRICE_REF = 'dic 2026';
export const PRICES = {
  muslo: 13500, pechuga: 18500, molida: 28000, res: 40000, cerdo: 24000, pescado: 25000, atun: 40000, huevo: 600,
  higado: 12000, corazon: 14000, lenteja: 11000, frijol: 12000, whey: 220000, yogur: 20000, leche: 4500, requeson: 18000,
  arroz: 4000, papa: 2800, platano: 3500, pasta: 8000, avena: 9000, pan: 12000, arepa: 9000, banano: 3000, camote: 4000, yuca: 2800,
  'veg-zanahoria': 3000, 'veg-brocoli': 8000, 'veg-habichuela': 5000, 'veg-tomate-y-cebolla': 4500, verduras: 5000, zuquini: 4000,
  aguacate: 8000, mani: 20000, aceite: 10000,
};
/** Corrientazo (almuerzo ejecutivo) promedio: se suma aparte porque no se compra en el mercado. */
export const EATOUT_COP = 16000;
/** Precio unitario (por kg o por huevo) a usar: el del usuario si lo anotó, si no el de referencia. */
export const unitPrice = (id, my = {}) => { const m = +my[id]?.v; return m > 0 ? { v: m, src: 'mine' } : { v: PRICES[id] ?? (String(id).startsWith('veg-') ? PRICES.verduras : 0), src: 'ref' }; };
/** Costo de una fila de la lista de compras (need = gramos o huevos). Redondeado a $50. */
export function itemCost(row, my = {}) {
  const u = unitPrice(row.id, my), c = row.id === 'huevo' ? row.need * u.v : row.need / 1000 * u.v;
  return { cost: Math.round(c / 50) * 50, unit: u.v, src: u.v ? u.src : 'none' };
}
/** Costo total de una lista de compras. */
export function listCost(list, my = {}) {
  let total = 0, mine = 0;
  const rows = list.map(r => { const c = itemCost(r, my); total += c.cost; if (c.src === 'mine') mine++; return { ...r, ...c }; });
  return { total: Math.round(total / 100) * 100, rows, mine, n: list.length };
}
/** Costo del menú: mercado + corrientazos, y su proyección a semana (7 días) y mes (30.4 días). */
export function menuCost(menu, my = {}) {
  const days = menu.days.filter(d => d.length).length || 1, c = listCost(groceries(menu), my);
  const outN = menu.days.reduce((a, ms) => a + ms.filter(m => m.prep === 'fuera').length, 0), all = c.total + outN * EATOUT_COP, per = all / days;
  return { ...c, eatout: outN * EATOUT_COP, all, days, perDay: Math.round(per / 100) * 100, week: Math.round(per * 7 / 100) * 100, month: Math.round(per * 30.4 / 1000) * 1000 };
}
/** Dietas predeterminadas por presupuesto: fijan presupuesto, proteínas base y suplementos; respetan lo demás (comidas, tiempo, nevera, odios). */
export const BUDGET_PRESETS = {
  economico: { n: '💸 Económica', d: 'Huevo, muslo de pollo, hígado o corazón, lentejas y fríjol, con arroz, papa, arepa, avena y banano. Cocinas en tanda y no botas comida.', proteins: ['pollo', 'huevo', 'visceras', 'legumbres'], whey: false },
  medio: { n: '⚖️ Media', d: 'Pechuga, carne molida, atún y huevo, con yogur griego, arroz, papa, pasta y avena. Más variedad sin disparar el gasto.', proteins: ['pollo', 'molida', 'atun', 'huevo', 'legumbres'], whey: null },
  libre: { n: '🥩 Alta', d: 'Res magra, pescado, pechuga, atún y whey, con yogur griego y requesón. Lo más magro y práctico, con la mayor variedad.', proteins: ['pollo', 'res', 'pescado', 'atun', 'huevo'], whey: true },
};
export function presetPrefs(prefs = {}, key) {
  const P = BUDGET_PRESETS[key]; if (!P) return prefs;
  let supps = [...(prefs.supps || [])]; if (P.whey === false) supps = supps.filter(s => s !== 'whey'); if (P.whey && !supps.includes('whey')) supps.push('whey');
  return { ...prefs, budget: key, proteins: [...P.proteins], supps, preset: key };
}
/** Costo semanal estimado de cada dieta predeterminada con TU meta y tus preferencias (mismas semillas = comparables). */
export function presetCosts(target, prefs = {}, { seed = 0, goal = 'maint', kg = 0, my = {} } = {}) {
  return Object.fromEntries(Object.keys(BUDGET_PRESETS).map(k => {
    try { const m = generateMenu(target, presetPrefs(prefs, k), seed, { count: 7, goal, kg }); return [k, menuCost(m, my)]; } catch { return [k, null]; }
  }));
}

/* ---------- Estrategia personalizada ---------- */
export function strategy({ target, prefs = {}, goal = 'maint', trainDays = 3, kg = 0 }) {
  const out = [], meals = +prefs.meals || 3, perMeal = Math.round(target.p / meals);
  out.push({ cut: `Definición: déficit moderado (≈20 %) con proteína alta (${target.p} g). Ritmo objetivo: perder ~0.5–0.7 % del peso por semana (la evidencia en culturismo natural pide 0.5–1 % para no perder músculo); si tu tendencia de peso se estanca 10-14 días, te propongo −100 a −150 kcal (tú lo confirmas). A mitad de la fase te propongo 1 semana de pausa en mantenimiento.`,
    maint: `Mantenimiento: ${target.kcal} kcal estables; usa el peso semanal solo para detectar derivas.`, bulk: `Volumen limpio (+5-15 % según tu nivel: más el principiante, menos el avanzado): sube ~0.25-0.5 % del peso por semana; si subes más rápido, es grasa y te propongo recortar 100-150 kcal (tú lo confirmas).` }[goal]);
  // Schoenfeld & Aragon 2018: ≥0.4 g/kg por comida en ≥4 comidas maximiza la síntesis muscular (tope útil ~0.55 g/kg por comida)
  if (kg > 0) { const pk = perMeal / kg, lo = Math.round(0.4 * kg);
    out.push(meals < 4 && pk > 0.55 ? `💪 Con ${meals} comidas te tocan ~${perMeal} g de proteína por comida (${pk.toFixed(2)} g/kg). Los estudios muestran que rinde más repartirla en 4+ tomas de ~${lo} g (0.4 g/kg): suma un snack proteico (yogur, huevos duros o batido) cambiando a 4 comidas.`
      : `💪 Proteína por comida: ~${perMeal} g (${pk.toFixed(2)} g/kg). Está en la zona que más músculo construye (≥0.4 g/kg = ${lo} g en cada una de 4+ comidas).`); }
  out.push('🥦 Mínimo 5 porciones de fruta y verdura al día (guías alimentarias de Colombia/ICBF): el menú ya trae verdura en almuerzo y cena; suma una fruta entera en el snack. Fibra = saciedad en definición y mejor digestión en volumen.');
  // v36: logística real del día (lo que más hace fallar una dieta no son los macros, es no tener la comida lista)
  if (prefs.bfast === 'noche') out.push('🌙 Desayunos la noche anterior: cada noche, 2-3 minutos antes de dormir, deja listo el de mañana (frasco de overnight oats, huevos duros o arepa rellena en tupper). La app te lo recuerda en el check-in nocturno.');
  if (prefs.bfast === 'frio') out.push('🧊 Desayunos fríos de nevera: prepara 3-4 de una vez (overnight oats, bowls de yogur, huevos duros) y cómelos directo de la nevera, sin cocinar ni calentar.');
  if (prefs.bfast === 'rapido') out.push('⚡ Desayunos de 2 minutos: yogur griego, batido o huevos duros ya hechos. Ten siempre stock para no saltarte la proteína de la mañana.');
  if (prefs.lunch === 'tupper') out.push(`🍱 Tupper: cocina la proteína y el carbohidrato en tanda y arma ${prefs.micro === 'no' ? 'comidas que se comen FRÍAS (ensaladas de arroz o papa, sándwich): no tienes microondas' : 'los tuppers para 3 días; el resto, congélalo y pásalo a la nevera la noche anterior'}.`);
  if (prefs.lunch === 'fuera') out.push('🍽️ Almuerzas fuera: el menú usa un corrientazo ajustado (proteína doble, arroz a la mitad, ensalada). Cuando comas algo distinto, usa «Comí fuera / Salva el día» y la app reajusta tu cena.');
  if ((prefs.prepday || []).includes('dom') || (prefs.prepday || []).includes('mie')) out.push(`🔪 Cocina en tanda el ${(prefs.prepday || []).filter(d => d === 'dom' || d === 'mie').map(d => (d === 'dom' ? 'domingo' : 'miércoles')).join(' y el ')}: proteína, arroz/papa y verduras cortadas. Con eso tienes la base de 3-4 días.`);
  if (DIET_STYLES[prefs.dietStyle]) out.push(`${DIET_STYLES[prefs.dietStyle].n}: ${DIET_STYLES[prefs.dietStyle].d} Comidas sugeridas: ${DIET_STYLES[prefs.dietStyle].meals}.`);
  const hrs = (TIMES[meals] || TIMES[3]).map(h => { const [a, b] = h.split(':').map(Number); return `${((a + 11) % 12) + 1}:${String(b).padStart(2, '0')} ${a < 12 ? 'a. m.' : 'p. m.'}`; }).join(' · ');
  out.push(`⏰ Horario sugerido (${meals} comidas): ${hrs} → deja 3-5 h entre comidas, con ~${perMeal} g de proteína en cada una; la comida previa al entreno 1.5-3 h antes y una con proteína + carbohidrato dentro de las 2 h después. ${{ cut: 'En definición, lleva algo más de proteína a la cena para controlar el hambre y haz la última comida ≥2 h antes de dormir.', maint: '', bulk: 'En volumen no te saltes comidas; si cuesta llegar a las calorías, suma un batido entre comidas.' }[goal] || ''}`);
  out.push(`Reparte ${target.p} g de proteína en ${meals} comidas (≈${perMeal} g cada una). Esa es la clave para conservar/ganar músculo.`);
  if (prefs.budget === 'economico') out.push('Presupuesto económico: tu base son huevo, muslo de pollo, hígado/corazón de res, lentejas, fríjoles, arroz y papa — las proteínas más baratas por gramo. Compra la carne en bandeja grande, porciónala y congela.');
  else if (prefs.budget === 'medio') out.push('Presupuesto medio: alterna pechuga, carne molida y pescado con huevo y legumbres para equilibrar costo y variedad.');
  else if (prefs.budget === 'libre') out.push('Sin límite de presupuesto: prioriza cortes magros (pechuga, res magra, pescado) para ajustar grasa con precisión.');
  if (prefs.fridge === 'si' || prefs.style === 'batch') out.push('Nevera: cocina 1–2 veces por semana (p. ej. domingo y miércoles) y deja desayunos/cenas en recipientes. Carne y arroz cocidos duran 3–4 días refrigerados; congela lo que pasa de ese día.');
  else if (prefs.fridge === 'mixto') out.push('Mixto: deja listos solo desayuno y una cena (overnight oats, pollo desmechado) y cocina fresco el almuerzo.');
  if (prefs.cook === 'rapido') out.push('Poco tiempo: el menú prioriza comidas de ≤15 min o recalentables en 3–5 min.');
  if (prefs.eatsout === 'si') out.push('Corrientazo: pide la proteína doble, arroz a la mitad, fríjoles o ensalada extra, y cambia el jugo azucarado por agua. Regístralo como estimación.');
  const B = { antojos: 'Antojos: deja 150–200 kcal libres al día (banano con yogur o una porción pequeña de lo que se te antoja) en vez de prohibírtelo.', tiempo: 'Falta de tiempo: congela porciones sueltas y ten siempre atún, huevos y yogur como plan B de 5 minutos.', fuera: 'Comer fuera: decide la comida antes de llegar y pide proteína + verdura primero.', cocinar: 'No sabes cocinar: empieza con 2 recetas base (bowl de pollo con arroz y huevos revueltos) y repítelas dos semanas.', dinero: 'Dinero: planifica con la lista de compras de abajo y evita comprar por impulso.', hambre: 'Mucha hambre: sube verduras y fruta (volumen), toma agua y deja la proteína en cada comida.' };
  (prefs.barriers || []).forEach(k => B[k] && out.push(B[k]));
  if ((prefs.supps || []).includes('whey')) out.push('Whey: úsalo para completar proteína (snack o desayuno); no reemplaza comida real.');
  if ((prefs.supps || []).includes('creatina')) out.push('Creatina: 3–5 g al día, cualquier hora; toma suficiente agua.');
  out.push(`Entrenas ${trainDays} días/semana: pon la comida con más carbohidrato 1–2 h antes de entrenar y proteína en las 2 h posteriores.`);
  return out;
}


/* ---------- v32: alimentos disponibles por presupuesto y selector «Elige tus alimentos» ---------- */
export const GROUPS = [['prot', 'Proteínas'], ['dairy', 'Lácteos'], ['supp', 'Suplementos'], ['carb', 'Carbohidratos'], ['veg', 'Verduras'], ['fat', 'Grasas']];
/** Opción del cuestionario (pollo, huevo…) a la que pertenece un alimento. */
export const optionOf = id => Object.keys(OPT2FOODS).find(o => OPT2FOODS[o].includes(id));
/** Qué alimentos entran en cada presupuesto (nombres cortos por grupo); null si aún no eligió presupuesto. */
export function budgetFoods(b) {
  const max = { economico: 1, medio: 2, libre: 3 }[b]; if (!max) return null;
  const out = {}; for (const [kind, label] of GROUPS) out[label] = Object.values(FOODS).filter(f => f.kind === kind && f.tier <= max).map(f => f.s);
  return out;
}
/** Todos los alimentos agrupados con su estado. why: 'budget' (fuera de presupuesto), 'diet' (restricción), 'pick' (no elegido aún), '' (disponible). off = no se usará. */
export function foodChoices(prefs = {}) {
  const maxTier = { economico: 1, medio: 2, libre: 3 }[prefs.budget] || 2, rs = prefs.restrict || [], ex = [...(prefs.excluded || []), ...derivedExcluded(prefs)], veg = rs.includes('vegetariano'), pool = new Set(proteinPool(prefs).pool);
  return GROUPS.map(([kind, label]) => ({ kind, label, items: Object.entries(FOODS).filter(([, f]) => f.kind === kind).map(([id, f]) => {
    let why = '';
    if (f.tier > maxTier) why = 'budget';
    else if (kind === 'dairy' && rs.includes('lacteos')) why = 'diet';
    else if ((id === 'pan' || id === 'pasta') && rs.includes('gluten')) why = 'diet';
    else if (veg && MEAT.includes(id)) why = 'diet';
    else if (kind === 'prot' && !pool.has(id)) why = ex.includes(id) ? '' : 'pick';
    else if (id === 'whey' && !(prefs.supps || []).includes('whey')) why = 'pick';
    return { id, n: f.n, tier: f.tier, why, off: !!why || ex.includes(id) };
  }) }));
}
/* ---------- v36: «Comí fuera / Salva el día» ----------
   day = comidas del día (menú), T = meta {kcal,p,c,f}, eaten = {k, p, f?} de lo que comiste FUERA del plan, at = índice de la comida que
   reemplazó (las anteriores se dan por comidas tal cual). Recalcula SOLO las comidas que faltan para que el día cierre en la meta:
   proteína primero, grasa después y el carbohidrato absorbe el resto (mismo ajuste que el menú). Si ya te pasaste, las comidas
   restantes quedan en proteína + verdura (sin carbohidrato ni grasa añadida) para salvar al menos la proteína. */
export function rescueDay(day = [], T, eaten = {}, at = 0) {
  const ms = structuredClone(day), i0 = Math.max(0, Math.min(ms.length, +at || 0)), before = ms.slice(0, i0), rest = ms.slice(i0 + 1);
  const k = Math.max(0, +eaten.k || 0), p = Math.max(0, +eaten.p || 0), f = eaten.f != null ? Math.max(0, +eaten.f) : Math.max(0, (k - 4 * p) * 0.4 / 9); // fuera de casa ≈ 40 % de la energía restante en grasa
  const ate = dayTotals(before); ate.k += k; ate.p += p; ate.f += f;
  const R = { kcal: Math.round(T.kcal - ate.k), p: Math.max(0, Math.round(T.p - ate.p)), f: Math.max(0, Math.round(T.f - ate.f)) };
  const orig = dayTotals(rest), minK = rest.length * 120; // nunca menos de ~120 kcal por comida (proteína magra + verdura)
  let mode = 'ok';
  if (!rest.length) mode = 'none';
  else if (R.kcal <= minK) { mode = 'over';
    rest.forEach(m => { m.items = m.items.filter(it => !['carb', 'fat'].includes(FOODS[it.id].kind)); const pi = m.items.find(it => PCAP[FOODS[it.id].kind]); if (pi && R.p > 0) setG(pi, Math.min(PCAP[FOODS[pi.id].kind], (R.p / rest.length) / (FOODS[pi.id].p / 100))); retot(m); m.rescued = 1; });
  } else { fitDay(rest, { kcal: R.kcal, p: R.p, f: R.f, c: 0 }); rest.forEach(m => { m.rescued = 1; }); }
  const after = dayTotals(rest), total = { k: Math.round(ate.k + after.k), p: Math.round(ate.p + after.p) };
  const note = mode === 'none' ? 'Era tu última comida del día: mañana sigues el plan normal. Un día no arruina el progreso; la semana sí.'
    : mode === 'over' ? `Con lo que comiste ya cubriste las calorías del día. Lo que queda: solo proteína y verdura para completar ~${R.p} g de proteína. Mañana, plan normal (sin compensar de más).`
      : `Reajusté ${rest.length === 1 ? 'tu última comida' : `tus ${rest.length} comidas restantes`}: ${Math.round(orig.k)} → ${Math.round(after.k)} kcal, con ${Math.round(after.p)} g de proteína. El día cierra en ~${total.k} kcal.`;
  return { mode, at: i0, eaten: { k: Math.round(k), p: Math.round(p), f: Math.round(f) }, target: R, before: { k: Math.round(orig.k), p: Math.round(orig.p) }, after: { k: Math.round(after.k), p: Math.round(after.p) }, total, meals: rest, note };
}

/* ---------- v36: cambio de ingrediente en 1 toque ----------
   Equivalencias exactas por el macro que importa en cada grupo: proteínas y lácteos por PROTEÍNA, carbohidratos por CARBOHIDRATO,
   grasas por GRASA y verduras por gramos. Devuelve los gramos nuevos y la diferencia de kcal/proteína para decidir con datos. */
const SWAP_BY = { prot: 'p', dairy: 'p', supp: 'p', carb: 'c', fat: 'f', veg: 'g' };
// Cambios con sentido culinario: carne ↔ carne/huevo/legumbre, lácteo ↔ lácteo/batido (nadie cambia el yogur del bowl por hígado).
const SWAP_POOL = { prot: ['prot'], dairy: ['dairy', 'supp'], supp: ['supp', 'dairy'], carb: ['carb'], fat: ['fat'], veg: ['veg'] };
/** Ids que NO pueden entrar en un cambio: fuera de presupuesto, restricción, proteína no elegida u odiada (lo mismo que «Elige tus alimentos»). */
export const swapExclude = (prefs = {}) => foodChoices(prefs).flatMap(g => g.items.filter(i => i.off).map(i => i.id));
export function foodSwaps(item, { exclude = [], n = 4 } = {}) {
  const F = FOODS[item?.id]; if (!F) return [];
  const by = SWAP_BY[F.kind], base = m100(F, item.g), ban = new Set([item.id, ...exclude]);
  const pool = Object.entries(FOODS).filter(([id, f]) => !ban.has(id) && SWAP_POOL[F.kind].includes(f.kind) && (by !== 'p' || f.p >= 8));
  return pool.map(([id, f]) => {
    let g = by === 'g' ? item.g : base[by] / ((f[by] || 0.01) / 100);
    const it = { id, g }; setG(it, Math.min(PCAP[f.kind] || ccap0(id), g)); const x = m100(f, it.g);
    return { id, n: f.n, g: it.g, text: it.text, k: Math.round(x.k), p: Math.round(x.p), c: Math.round(x.c), f: Math.round(x.f), dk: Math.round(x.k - base.k), dp: Math.round(x.p - base.p), same: f.kind === F.kind,
      off: by === 'g' ? 0 : Math.abs(x[by] - base[by]) };
  }).filter(o => o.g >= 5 && o.off <= Math.max(3, 0.1 * (by === 'g' ? 0 : base[by]))) // fuera las que no llegan a igualar el macro (porción en su tope)
    .sort((a, b) => (b.same - a.same) || Math.abs(a.dk) - Math.abs(b.dk)).slice(0, n);
}
const ccap0 = id => (FOODS[id].kind === 'carb' ? ccap(id) : FOODS[id].cap || 600);
/** Aplica el cambio a una comida (copia): cambia el ingrediente, recalcula sus totales y el nombre si lo mencionaba. */
export function swapInMeal(meal, idx, to) {
  const m = structuredClone(meal), it = m.items[idx]; if (!it || !FOODS[to?.id]) return m;
  const from = FOODS[it.id]; it.id = to.id; setG(it, to.g); retot(m);
  if (from.s && m.name.toLowerCase().includes(from.s.toLowerCase())) m.name = m.name.replace(new RegExp(from.s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), FOODS[to.id].s);
  m.swapped = 1; return m;
}
/** Comidas del día que NO se pudieron armar con las exclusiones actuales (lista vacía = todo bien). */
export function checkMenu(target, prefs = {}) {
  try {
    const m = generateMenu(target, prefs, 0, { count: 1 }), want = {}, got = {};
    (SLOTS[+prefs.meals || 3] || SLOTS[3]).forEach(([sl]) => { want[sl] = (want[sl] || 0) + 1; });
    (m.days[0] || []).forEach(x => { got[x.slot] = (got[x.slot] || 0) + 1; });
    return Object.keys(want).filter(sl => (got[sl] || 0) < want[sl]);
  } catch { return []; }
}
