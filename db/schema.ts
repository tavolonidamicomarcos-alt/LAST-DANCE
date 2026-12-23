import {sqliteTable,text,integer,primaryKey} from 'drizzle-orm/sqlite-core'

/** Diario antiguo: un único JSON. Se conserva intacto como origen de la migración y copia de seguridad. */
export const diary=sqliteTable('diary',{id:integer('id').primaryKey(),version:integer('version').notNull(),data:text('data').notNull()})

/** Una fila por dato (ejercicio, rutina, sesión, carrera…), cada una con su propia versión. */
export const fichas=sqliteTable('fichas',{
  tipo:text('tipo').notNull(),
  id:text('id').notNull(),
  version:integer('version').notNull(),
  borrada:integer('borrada').notNull().default(0),
  dato:text('dato').notNull(),
  actualizada:integer('actualizada').notNull(),
},t=>[primaryKey({columns:[t.tipo,t.id]})])

/** Cambios ya aplicados. Permite repetir un envío sin duplicarlo. `valido` NOT NULL anula la transacción si hay conflicto. */
export const cambios=sqliteTable('cambios',{id:text('id').primaryKey(),valido:integer('valido').notNull(),creado:integer('creado').notNull()})
