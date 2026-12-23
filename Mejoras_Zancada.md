# Zancada · Encargo de rediseño y desarrollo para Claude

Quiero que trabajes sobre el código adjunto y me entregues una versión funcional, completa y probada de Zancada en español de España. La uso sobre todo con el móvil mientras entreno. Mi prioridad es poder abrir una rutina, ver qué hice la última vez, apuntar una serie y continuar sin navegar por varias pantallas. Conserva las carreras, caminatas, pasos, objetivos y registros de fuerza. Empieza por implementar las prioridades 1 y 2. Continúa con el resto en orden. Si algo queda pendiente, identifícalo expresamente.

## Qué falla en la versión actual

- En `app/gym.jsx`, los nombres salen de los registros y del catálogo fijo de `app/strength.mjs`. Puedo eliminar una entrada de una fecha, pero un ejercicio predeterminado siempre vuelve a aparecer. Renombrarlo en una fecha puede partir su historial.
- Se guarda un ejercicio cada vez. Durante una rutina debo cambiar de grupo, buscar el ejercicio y abrir otro formulario. No puedo ver de un vistazo lo que queda hoy.
- El botón de cabecera y el botón del ejercicio pueden abrir formularios distintos si ya entrené hoy. Guardar por segunda vez el mismo ejercicio en la misma fecha provoca un bloqueo.
- Al cambiar de mes, las estadísticas cambian, pero siguen visibles los registros de otras fechas y la recomendación más reciente. Hay que distinguir claramente el periodo analizado de la próxima sesión.
- El resumen está centrado en correr. El entrenamiento de fuerza queda aislado. En móvil se esconde la lista lateral con los porcentajes.
- `app/api/registro/route.ts` guarda todo el diario en un único JSON con versión. Dos pestañas pueden entrar en conflicto y obligar a recargar, con riesgo de perder el borrador.

## Prioridad 1 · Control de los ejercicios y los datos

1. **Eliminar, archivar y restaurar ejercicios.** Añade un menú visible «···» en cada ejercicio y una pantalla «Gestionar ejercicios» con buscador. Permite ocultar los predeterminados aunque nunca se hayan usado. Para los personalizados, ofrece archivar conservando historial y eliminar definitivamente. Si hay registros, muestra el nombre y cuántas sesiones y series se verán afectadas. Ofrece cancelar, archivar o confirmar el borrado irreversible. Distingue «Quitar de la rutina», «Borrar esta serie», «Borrar este registro» y «Eliminar ejercicio». Nunca borres otros ejercicios del mismo día.
2. **Identidad estable.** Usa identificadores independientes del nombre, con marca de archivado y estado de visibilidad persistente para el catálogo inicial. Renombrar o mover de grupo debe conservar fechas, gráficas, récords y rutinas. Si se fusionan duplicados, muestra una vista previa y resuelve las coincidencias de fecha sin descartar series.
3. **Edición rápida.** Permite reordenar, duplicar y corregir series. Añade «Deshacer» para cambios recuperables. Si ya hay series hoy, abre el registro existente o permite otra sesión diferenciada por hora.
4. **Copia de seguridad.** Exporta todos los datos a JSON versionado y ofrece CSV para Excel con fechas, ejercicio, serie, carga, repeticiones y esfuerzo. La importación debe validar, previsualizar, prevenir duplicados y permitir cancelar antes de escribir.
5. **Fiabilidad.** Guarda borradores al cambiar de pestaña o bloquear el móvil. Indica «Guardado», «Pendiente» y «Sin conexión». Recupera errores de red y conflictos de versión sin sobrescribir otra sesión. Evita duplicados por doble toque.

## Prioridad 2 · Entrenar desde el móvil

6. **Inicio «Hoy».** Muestra la rutina prevista, el último entrenamiento y un botón principal «Empezar» o «Continuar». Incluye accesos directos a registrar cardio y pasos. Evita que una ilustración desplace la tarea principal fuera de la pantalla.
7. **Rutinas reutilizables.** Permite crear, editar, copiar y ordenar rutinas con distintos grupos. Configura ejercicios, series, rango de repeticiones, descanso y días de la semana. Incluye plantillas opcionales de cuatro días y una rutina libre. Cambiar una plantilla nunca debe modificar una sesión pasada.
8. **Modo entrenamiento.** Una pantalla con todos los ejercicios del día, duración, series completadas y progreso. Para cada serie muestra «Anterior», «kg», «Reps» y «Hecha». Un toque marca la serie y activa el descanso. Precargar valores anteriores debe dejar las series pendientes. Permite saltar, sustituir y añadir ejercicios sin perder el resto.
9. **Descanso automático.** Cuenta atrás configurable por ejercicio, con pausa, saltar y ajustes de 15 segundos. Usa la hora de finalización para recuperar el tiempo al volver al navegador. Sonido o vibración opcionales si el dispositivo los admite.
10. **Tipos de carga.** Distingue barra total, mancuerna por mano, peso corporal, lastre, asistencia, bandas y ejercicios por tiempo. Identifica calentamiento y series efectivas. Evita mezclar unidades o tratar una reducción de asistencia como retroceso.
11. **Diseño.** Navegación inferior estable, controles táctiles de al menos 44 px, contraste legible, campos numéricos con coma o punto y botones de incrementar y reducir. Mantén visibles los valores de la última sesión durante la edición. Prueba con teclado abierto y anchos de 320, 390 y 430 px.
12. **Cierre de sesión deportiva.** Muestra duración, ejercicios, series, volumen, récords y notas. Permite guardar una sesión parcial y convertirla en rutina.

## Prioridad 3 · Progreso que se pueda interpretar

13. **Gráficas por ejercicio.** Incluye carga máxima, repeticiones a carga fija, series efectivas y volumen. Filtros de 4, 12 y 52 semanas y todo el historial. Tocar un punto debe abrir el registro. Añade una tabla accesible.
14. **Informe mensual.** Muestra en una sola vista todos los ejercicios por grupo con valor anterior, actual, variación y número de sesiones. Compara series equivalentes con el mismo equipo, unidad y repeticiones. Ejemplo válido de 50 kg × 10 a 55 kg × 10, +10 %. Con 55 kg × 6, indica que faltan series equivalentes. Para peso corporal compara repeticiones. Identifica meses incompletos y evita promediar porcentajes de ejercicios incompatibles.
15. **Progresión adaptada al material.** Permite definir incrementos reales por ejercicio y pesos disponibles. Si el cálculo da 20,5 kg y solo tengo 20 y 22,5, evita recomendar una carga inexistente o redondear al alza automáticamente. Explica qué serie o condición falta para progresar. Conserva el criterio de técnica, margen, dolor y dos sesiones comparables. Tras una pausa larga pide reevaluar la carga.
16. **Esfuerzo y estancamiento.** Registra repeticiones en reserva por serie de forma opcional. Señala varias sesiones comparables sin mejora y ofrece revisar descanso, técnica y objetivo. Evita diagnósticos y aumentos automáticos.
17. **Récords y fuerza estimada.** Separa récords de carga, repeticiones y volumen. Si calculas una repetición máxima estimada, identifica la fórmula, sus límites y las series utilizadas. No la presentes como una carga que el usuario deba probar.
18. **Calendario unificado.** Diferencia fuerza, correr, caminar, descanso y sesiones previstas. Permite abrir un día y editar cada actividad. Separa el total de pasos del móvil de la distancia de entrenamiento para evitar duplicados.
19. **Mapa muscular.** Vista frontal y posterior pulsable con series directas por semana y fecha del último entrenamiento. Distingue grupos secundarios. Etiqueta los datos como actividad registrada y evita afirmar que miden recuperación fisiológica.
20. **Seguimiento corporal opcional.** Peso, perímetros y tendencia semanal con posibilidad de ocultar, exportar y eliminar datos. Sin fotos obligatorias.
21. **Accesibilidad y acabado.** Modo oscuro, estados vacíos útiles, textos claros, confirmación visible del guardado y avisos que se entiendan sin depender del color.

## Arquitectura y entrega

- Revisa primero `app/page.jsx`, `app/gym.jsx`, `app/strength.mjs`, `app/globals.css`, `app/api/registro/route.ts`, `db/schema.ts` y `drizzle/`. El proyecto usa React, Vinext, Cloudflare Workers, D1 y Drizzle. El README original describe la plantilla. Consulta `LEEME_ZANCADA.md` para la copia.
- Separa componentes, cálculos, almacenamiento y validación. Añade pruebas a la lógica de progresión. Valida también en servidor. Mantén la compatibilidad con diarios antiguos que solo tienen runs, goals y steps o que tienen gym sin catálogo.
- Prepara una migración aditiva, verificable e idempotente. Conserva los identificadores, las notas y el historial. Haz la prueba con datos ficticios. No cambies migraciones aplicadas. Documenta cómo hacer copia, migrar y volver atrás.
- Conserva el acceso privado. Si propones otro alojamiento, implementa autenticación y aislamiento por usuario antes de habilitar datos reales. No publiques ni accedas a producción. Entrega los archivos completos, instrucciones locales, pruebas ejecutadas y limitaciones.

## Pruebas que quiero ver antes de darlo por terminado

- Ocultar «Press de banca», recargar y restaurarlo. Renombrar un ejercicio propio sin perder la gráfica. Eliminar solo una de tres series.
- Archivar un ejercicio con historial y comprobar que permanece en el calendario. Borrar uno definitivamente tras confirmar y verificar que otro del mismo día sigue intacto.
- Completar dos ejercicios de grupos distintos, bloquear el móvil durante el descanso y reabrir sin perder tiempo ni datos. Recuperar un borrador tras un error de red.
- Comprobar porcentajes positivos, negativos, pesos cero, meses sin datos, diciembre a enero y cambios de equipo. Una serie con dolor nunca debe producir una recomendación de subir peso.
- Abrir un diario antiguo, editar fuerza y confirmar que siguen intactos carrera, caminata, objetivos y pasos. Exportar, importar en una base vacía y comparar los totales.
