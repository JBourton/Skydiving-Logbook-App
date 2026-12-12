import { randomUUID } from 'node:crypto'
import { asc, eq, sql } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { jumps, users } from '~/adapters/db/schema'
import { createTestDatabase } from '~/test-support/pglite'
import { DrizzleJumpRepository } from './drizzle-jump-repository'

describe('DrizzleJumpRepository.deletePermanently on Postgres', () => {
  // with an index Postgres happens to walk the jumps in number order, which hides the problem. A small
  // table in production may well get a plain scan in storage order instead, so I turn the indexes off
  // here. Without migration 0003 this fails with a duplicate key, since 4 becomes 3 while 3 is still there.
  it('renumbers whatever order Postgres visits the rows in', async () => {
    const { client, db } = await createTestDatabase()
    try {
      await client.exec('set enable_indexscan = off; set enable_bitmapscan = off; set enable_indexonlyscan = off;')
      const [user] = await db.insert(users).values({ email: `${randomUUID()}@example.test` }).returning({ id: users.id })
      if (!user) throw new Error('User insert returned no row')
      const repository = new DrizzleJumpRepository(db)

      const firstJump = await repository.create(user.id, { jumpNumber: 1, date: '2026-06-01' })
      for (const jumpNumber of [2, 3, 4, 5, 6]) await repository.create(user.id, { jumpNumber, date: '2026-06-01' })
      // an edit gives each of these a new row version at the end of the table, so storage order ends up 1, 6, 5, 4, 3, 2
      for (const jump of (await repository.listByUser(user.id)).reverse().slice(0, 5)) await db.update(jumps).set({ description: 'moved to the back' }).where(eq(jumps.id, jump.id))

      await repository.deletePermanently(user.id, firstJump.id)
      const numbersLeft = await db.select({ jumpNumber: jumps.jumpNumber }).from(jumps).where(eq(jumps.userId, user.id)).orderBy(asc(jumps.jumpNumber))
      expect(numbersLeft.map((row) => row.jumpNumber)).toEqual([1, 2, 3, 4, 5])
      expect((await db.execute(sql`select count(*)::int as clashes from jumps group by user_id, jump_number having count(*) > 1`)).rows).toEqual([])
    } finally {
      await client.close()
    }
  })
})
