# AGRESSIVE LIFT

Entrenador y nutricionista con IA en una PWA sin framework ni compilación: rutinas con progresión, descansos inteligentes, dietas con lista de compras y seguimiento. Funciona sin conexión y guarda los datos en el dispositivo.

## Estructura

```
index.html            Arranque: selector de perfil, pantalla de error y carga de js/app.js
manifest.json         Manifiesto de la PWA
sw.js                 Service worker (debe quedarse en la raíz: su carpeta define el alcance)
css/styles.css        Estilos: base móvil + tablet (≥700 px) + escritorio (≥1080 px)
js/app.js             Interfaz: estado único (S), vistas por plantillas y acciones (ACT)
js/session.js         Sesión guiada: calentamiento ≤5 min, cardio por objetivo, descanso al cambiar de ejercicio
js/exdb.js            Catálogo de ejercicios, Smart Swap, descanso entre series, recuperación, niveles
js/engine.js          Motor determinista: calorías, macros, autorregulación de cargas, reportes
js/nutrition.js       Entrevista nutricional, estilos de dieta, menús, compras y tandas de cocina
js/supabase.js        Conexión con la IA (Gemini / OpenAI / proxy), login y licencias opcionales
js/store.js           Persistencia en IndexedDB por perfil, respaldo y restauración
js/pdf.js             PDF semanal y mensual
assets/               Logo e iconos
supabase/schema.sql   Tablas y políticas (solo si se activa login + licencia)
supabase/functions/ai Edge Function: proxy seguro hacia el modelo de IA
tests/                Pruebas de la lógica pura (Node)
docs/                 Ejemplo del PDF semanal
```

## Ejecutar en local

Los módulos ES necesitan un servidor (no abre con doble clic):

```
python -m http.server 8080
```

y abrir `http://localhost:8080`. Pruebas: `node tests/session.test.mjs` y `node tests/engine.test.mjs`.

## Publicar

Es un sitio estático: sube la carpeta completa (GitHub Pages, Netlify, Vercel…) **conservando las subcarpetas**. Si vienes de una versión anterior con todos los archivos en la raíz, borra del hosting los antiguos (`app.js`, `styles.css`, `logo.png`, etc.) para no dejar copias viejas.

Al publicar cambios, sube el número de `C` en `sw.js` y de `VERSION` en `js/app.js` para que los teléfonos descarguen la versión nueva.

## Conexión con la IA

Hay dos modos y ambos usan exactamente el mismo prompt, los mismos comandos y el análisis de fotos:

| Modo | Dónde vive la clave | Cómo se activa |
|---|---|---|
| Clave en el dispositivo | En el teléfono (localStorage) | Botón **🤖 IA** dentro de la app. `AIza…` usa Gemini (gratis), `sk-…` usa OpenAI |
| Proxy seguro | Secreto de Supabase | Rellenar `SUPABASE_URL` y `SUPABASE_ANON_KEY` en `js/supabase.js` y desplegar la función |

Desplegar el proxy:

```
supabase secrets set GEMINI_API_KEY=AIza...      # y/o OPENAI_API_KEY=sk-...
supabase functions deploy ai --no-verify-jwt
```

Sin IA la app sigue funcionando con sus reglas locales. Los números (cargas, calorías, descansos, cardio) siempre los calcula el motor determinista; la IA interpreta, conversa y propone, y la app valida cada comando antes de aplicarlo.

## Confirmación antes de generar (v35)

Ninguna rutina ni dieta se aplica sin confirmación. Cada generación (asistente inicial, entrenador con o sin IA, rutina de un día, perfil y macros, primer menú, nueva variante del menú) se ensaya sobre el estado real, se guarda como **propuesta** con su vista previa y se deshace. Al tocar **Confirmar** se aplica exactamente lo que se vio. La vista previa muestra:

- Rutina: calendario de 7 días con ejercicios y series×reps, minutos estimados por sesión, **series semanales por músculo frente al objetivo** (según nivel, objetivo y frecuencia), descansos por objetivo, progresión del bloque (RIR que baja semana a semana y descarga final) y avisos (volumen bajo, sesiones que no caben en el tiempo, recuperación).
- Dieta: metabolismo basal × factor de actividad (actividad diaria + días de entreno) = gasto, kcal y macros, proteína en g/kg y ritmo esperado.
- Menú: comidas de hoy y precisión de la semana frente a la meta de kcal y proteína.

Las propuestas sin decidir quedan en un aviso; las de días anteriores caducan (excepto la del asistente).

## Novedades v36

Todo lo que cambia la rutina o la dieta pasa por una propuesta con vista previa; los números los calcula el motor (`js/engine.js`, `js/nutrition.js`) y tienen prueba en `tests/`.

**Entrenamiento**
- **Check de recuperación** (sueño y agujetas): si es malo, propone solo por hoy −1 serie en accesorios y +1 RIR.
- **Expreso 25 min**: comprime la sesión a los compuestos con series efectivas.
- **Doble progresión y estancamiento**: microcarga, cambio de rango, descarga o variante.
- **Músculos prioritarios** (máx. 2): +20 % de series y van primero.
- **Calendario elástico**: si faltas, la sesión te espera.
- **Temporizador indestructible**: sobrevive al cierre de la app y avisa del tiempo de más.
- **Sonido, voz y destello** en cada serie, cambio de ejercicio, calentamiento y fin de sesión.
- **Mapa muscular** con modos de recuperación, volumen y prioridad, más el mini mapa en «Cómo se hace».

**Nutrición**
- **TDEE adaptativo**: tendencia de peso + puerta de adherencia y propuesta de ±100-150 kcal.
- **Pausa de dieta**: 1 semana en mantenimiento a mitad de la definición (estudio MATADOR). Es opcional desde la semana 4 y recomendada desde la 6. La fase se alarga una semana.
- **Proteína por comida**: ≥0,4 g/kg en 4 o más comidas (Schoenfeld y Aragon, 2018).
- **Fruta y verdura**: 5 porciones al día (ICBF).
- **Superávit de volumen por nivel**: +15/10/5 % (Iraki et al., 2019).
- **Preguntas prácticas**:
  - desayuno preparado la noche anterior, frío de nevera, caliente o rápido;
  - almuerzo en tupper, en casa o fuera;
  - si hay microondas;
  - qué días cocinas.
- **Más de 20 recetas de «prepara, guarda en la nevera, saca y come»** para desayunos, almuerzos, snacks y cenas: overnight oats, parfait, muffins de huevo, ensaladas de pasta, arroz o lentejas, burrito bowl, batidos en botella, arepas congelables, chili en tanda y changua.
- **Cambio de ingrediente** de 1 toque con el mismo macro. Respeta tus proteínas, tu presupuesto y el tipo de comida.
- **«Comí fuera / Salva el día»**: reajusta las comidas que quedan.
- **Cumplimiento semanal, check-in nocturno y recordatorio de respaldo.**
- **Precios y presupuesto**:
  - precios de referencia en Colombia (COP, dic-2026) para cada producto de la lista;
  - la app aprende tus precios al anotar peso y precio pagado;
  - costo estimado por semana, día y mes;
  - tope semanal de mercado;
  - 3 dietas predeterminadas (económica, media y alta), con las mismas calorías y proteína y su costo semanal.
- **Compras de la semana**:
  - por cada producto anotas el peso comprado y el valor total en COP;
  - la app calcula el precio por kg (o por huevo), cuánto falta comprar y la diferencia frente a la referencia;
  - muestra estimado, pagado y lo que falta, más el historial de gasto de las últimas 4 semanas;
  - la lista se puede compartir a Notas o WhatsApp desde la hoja de iOS.

**Referencias**
- ISSN (2017 y 2026): proteína de 1,6 a 2,2 g/kg.
- Helms et al. (2014): definición al 0,5-1 % del peso por semana y grasa del 15-30 %.
- Iraki et al. (2019): volumen +10-20 % y +0,25-0,5 %/semana.
- Schoenfeld y Aragon (2018).
- Byrne et al. (2018, MATADOR).
- Guías alimentarias de Colombia (ICBF).
- SIPSA-DANE y supermercados para los precios.

## iPhone (PWA en la pantalla de inicio)

- **Instalar**: Safari → Compartir → «Agregar a inicio».
  - Tras subir una versión nueva, abre la app con internet una vez para que el service worker se actualice.
  - Si se queda en la versión vieja, bórrala de inicio y agrégala de nuevo. Tus datos están en el perfil y se conservan, pero haz un respaldo antes.
- **Sonido**:
  - el primer toque en la app desbloquea el audio (es una regla de iOS);
  - con el interruptor de silencio activado no suena;
  - el iPhone no vibra desde la web, así que la app destella la pantalla.
- **Pantalla**: la app pide mantener la pantalla encendida durante el entrenamiento.
- **Diseño**: respeta el notch y la barra inferior, y los campos usan 16 px para que iOS no haga zoom.

## Generación de rutinas y dietas

- **Volumen semanal por músculo** (`E.volumeAim`): base por nivel (9/13/16 series) ajustada por músculo y objetivo; se reparte entre las sesiones de la semana (`E.splitSets`).
- **Tiempo**: cada sesión se recorta a la duración elegida (`X.fitSession`) quitando primero series de aislamiento, nunca por debajo de 2.
- **Fuerza**: el primer compuesto de cada músculo va a 3-6 o 5-8 reps; la autorregulación usa el rango de reps de cada ejercicio.
- **Calorías**: Mifflin-St Jeor × actividad real; en definición nunca por debajo del basal; superávit de volumen según nivel (+15/10/5 %). Proteína por objetivo (2,2 g/kg en definición, 1,8 en el resto) sobre peso de referencia si el IMC > 27.
- **Menús**: cada día se ajusta en tres pasos (proteína ±5 %, grasa ±10 %, kcal ±3 %) con topes por plato; si un perfil no puede llegar a la proteína o a las kcal, el menú lo avisa con una sugerencia.

## Sesión de entrenamiento

1. **Calentamiento y estiramiento dinámico** (nunca más de 5 min) armado con los músculos del día, con temporizador guiado.
2. **Series** con descanso según objetivo (fuerza > hipertrofia > definición), tipo de ejercicio, repeticiones, RIR, número de serie, nivel y edad.
   - **🚧 Ocupado**: si la máquina está ocupada, ofrece hasta 4 alternativas con otro equipo (mismo músculo y series, con peso sugerido) o «Hacerlo después» (pasa el ejercicio tras el siguiente pendiente, solo ese día).
   - **Cómo se hace**: imagen grande (animada, inicio o final, con velocidad y ampliación), músculo, equipo, dosis planeada, descanso según objetivo, RIR de la semana, técnica, respiración y errores comunes.
3. **Cambio de ejercicio**: descanso propio, calculado con el ejercicio que sigue (más si es un compuesto pesado o el mismo músculo) y contado desde la última serie. Aparece marcado entre tarjetas y en la barra superior.
4. **Cierre**: indica si toca cardio según el objetivo (definición, volumen, fuerza o mantenimiento), el tipo de sesión y lo hecho en la semana; estiramiento final y análisis opcional de la IA.

## Perfiles y licencias

Los perfiles (`juani`, `sebastian`) se definen en `index.html`, `js/store.js` y en `USERS` de la Edge Function. Para exigir login y licencia: `AUTH_ENABLED = true` en `js/supabase.js` y ejecutar `supabase/schema.sql`.
