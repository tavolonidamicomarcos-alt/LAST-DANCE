# Zancada · Copia de desarrollo

Versión 2. Fuente a812643ba5fe62476b0fa5811fc145316a17912a. Lee primero Mejoras_Zancada.md.

La copia incluye los 120 archivos versionados del proyecto. En .openai/hosting.json se sustituyó el identificador de despliegue. En app/api/registro/route.ts se quitó la carrera personal de ejemplo del diario inicial. El resto de los archivos originales se conserva byte por byte. No se incluyen credenciales, la base de datos privada, el historial Git, node_modules ni compilaciones. Esta copia empieza vacía. Mantén el manifiesto original al integrar los cambios en el sitio existente.

## Prueba local en una carpeta nueva

Usa Node.js 22.13 o superior y npm. Desde la raíz extraída del ZIP, instala las dependencias, genera la configuración local de Workers, aplica la migración una sola vez en una base local vacía y arranca el servidor.

```sh
npm run install:ci
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_lucky_rattler.sql
npm run dev
```

Abre la dirección que indique el terminal. Si ya existe la tabla diary en esa base local, omite la migración inicial. El README de la plantilla contiene los detalles del entorno. Usa datos ficticios. La versión actual depende del acceso privado de Sites y comparte un único diario dentro de esa instancia. No la expongas directamente en una dirección pública.
