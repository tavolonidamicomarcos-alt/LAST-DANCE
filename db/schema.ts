import {sqliteTable,text,integer} from 'drizzle-orm/sqlite-core'
export const diary=sqliteTable('diary',{id:integer('id').primaryKey(),version:integer('version').notNull(),data:text('data').notNull()})
