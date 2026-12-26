# Zancada · Versión 3

## Versión para GitHub Pages (sin servidor)

`docs/` contiene la aplicación ya compilada; GitHub solo entrega los archivos. Hay dos formas de usarla:

- **Con cuenta:** el diario se guarda en el dispositivo y se sube solo a Supabase, en un proyecto exclusivo de Zancada. Funciona sin conexión: lo pendiente se envía al volver.
- **Sin cuenta:** todo queda en ese dispositivo.

**Cuentas:** se crean en Supabase → Authentication → Users, con «Auto Confirm User». El registro público debe estar desactivado.

**Preparar la nube (una vez):** Supabase → SQL Editor → pegar `nube/zancada.sql` → Run. Crea dos tablas y dos funciones que empiezan por `zancada_`, con acceso por cuenta (RLS); no toca otras tablas. Se puede repetir. Para volver atrás, exporta antes una copia y borra solo esos cuatro objetos. La dirección y la clave pública están en `web/nube-config.js`; nunca pongas ahí una clave secreta.

- **Publicar:** en GitHub, Settings → Pages → Deploy from a branch → rama y carpeta `/docs` → Save.
- **Regenerar tras un cambio:** `npm run build:web`, comprobar con `npm run test:web`, `npm run test:nube` y `npm run test:accesible` y subir `docs/`.
- **Accesibilidad:** `test:accesible` pasa axe-core por todas las pantallas (claro, oscuro, ordenador, móvil tumbado y letra muy grande) y prueba la navegación. El tamaño del texto se guarda en cada aparato (`zancada-texto`), fuera del diario y sin sincronizar.
- **Datos antiguos:** Más → Copia de seguridad → Importar, con el archivo o pegando el texto de `/api/registro`.
- **Privacidad:** el código es público si lo es el repositorio. No subas nunca copias de tu diario al repositorio.

El resto de este documento describe la versión con servidor (Sites y D1), que se conserva.

Diario privado de fuerza, carreras, caminatas y pasos, pensado para usarlo con el móvil mientras se entrena. El encargo está en `Mejoras_Zancada.md`. El `README.md` describe la plantilla técnica de origen.

## Probar en local

Node.js 22.13 o superior y npm. Usa datos ficticios.

```sh
npm run install:ci
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_lucky_rattler.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0001_fichas_independientes.sql
npm start
```

Omite `0000` si esa base ya tiene la tabla `diary`. Cada migración se aplica una sola vez. `npm start` sirve la versión compilada, con apertura sin conexión. `npm run dev` sirve la de desarrollo, sin ella.

## Pruebas

```sh
npm test                  # cálculos, migración, copias, conflictos y cola sin conexión
npm run build && npm run test:navegador   # recorrido completo en Chromium, con D1 desechable
npm run lint && npx tsc --noEmit
```

Las pruebas de navegador necesitan Playwright, que no está entre las dependencias: `npm i --no-save playwright && npx playwright install chromium`. Con `FOTOS=carpeta` guardan capturas. No tocan `.wrangler/state`.

## Estructura

| Carpeta | Contenido |
| --- | --- |
| `lib/zancada/` | Lógica sin interfaz: `catalogo`, `modelo` (validación común a navegador y servidor), `fuerza` y `cardio` (cálculos), `acciones` (operaciones), `legado` (diario antiguo), `copia` (JSON, CSV, importación), `fusion` (conflictos), `almacen-cliente` y `almacen-servidor` |
| `components/zancada/` | Pantallas y piezas de interfaz |
| `app/api/registro/route.ts` | Lectura y escritura |
| `pruebas/` | Pruebas automáticas |

## Cómo se guardan los datos

- La tabla `fichas` tiene una fila por dato (ejercicio, rutina, sesión, carrera, día de pasos…), cada una con su versión. La tabla `cambios` recuerda los envíos aplicados para que repetir uno no lo duplique.
- El navegador guarda primero en el dispositivo y después envía. Lo pendiente sobrevive a cerrar la página.
- Si dos sesiones editan partes distintas, se combinan. Si editan lo mismo, se conserva lo guardado y se muestran las dos versiones para elegir.
- Los datos quedan en el almacenamiento del navegador. En un dispositivo compartido, borra los datos del sitio al terminar.

## Copia, migración y vuelta atrás

**1. Copia antes de actualizar.** Con la versión anterior abierta, visita `/api/registro` y guarda el contenido como `diario.json`. Esta versión puede importarlo.

**2. Migrar.** Publica conservando tu `.openai/hosting.json` original, con el identificador real del sitio, y aplica `drizzle/0001_fichas_independientes.sql`. Solo crea dos tablas. La primera lectura convierte el diario:

- La tabla `diary` se lee y nunca se modifica.
- Los identificadores de carreras y registros de fuerza se conservan. Los registros de fuerza de un mismo día forman una sesión.
- Se puede repetir sin duplicar. Un registro no válido no se pierde: sigue en `diary` y aparece en Más → Copia de seguridad.

**3. Comprobar.** En Más → Copia de seguridad, compara los totales con los de antes.

**4. Volver atrás.** Publica la versión anterior. Encontrará `diary` como estaba el día de la migración. Para llevar también lo nuevo, antes de volver descarga «formato antiguo» en Más → Copia de seguridad y genera el SQL:

```sh
node scripts/volver-atras.mjs zancada-formato-antiguo-AAAA-MM-DD.json > vuelta.sql
```

Ejecuta `vuelta.sql` en la base. Ese formato no admite rutinas, medidas, calentamientos, series por tiempo, bandas ni asistencia, pero siguen en `fichas`. Si después avanzas de nuevo, solo entran los registros nuevos. Lo que corrijas o borres en la versión antigua de un registro ya convertido no se traslada.

## Privacidad

Igual que la versión anterior, depende del acceso privado de Sites y hay **un único diario por instancia**, sin usuarios separados. No la publiques en una dirección abierta sin añadir antes autenticación y aislamiento por usuario.

## Limitaciones

- Con la pantalla bloqueada, el navegador puede detener la página y no sonar ni vibrar al acabar el descanso. El tiempo sigue siendo correcto al volver. Safari en iPhone no permite vibrar.
- La primera apertura en cada dispositivo necesita conexión.
- Los registros antiguos no indicaban el equipo. Se deduce del catálogo o del nombre («mancuerna», «barra», «banda»), y si no, se marca como «Máquina, polea u otro peso». Se puede corregir en cada registro.
- El volumen con mancuernas suma el peso por mano, tal como se anota.
- No se ha probado en un iPhone o Android físico ni en el alojamiento real.
