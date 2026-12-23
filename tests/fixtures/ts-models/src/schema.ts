import { integer, pgTable, serial, text } from 'drizzle-orm/pg-core'

export const orgs = pgTable('orgs', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
})

export const members = pgTable('members', {
  id: serial('id').primaryKey(),
  orgId: integer('org_id').notNull().references(() => orgs.id),
  note: text('note'),
})
