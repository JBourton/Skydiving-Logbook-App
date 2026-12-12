-- lets a permanent delete move every later jump down by 1 in a single statement. Postgres checks an
-- ordinary unique constraint row by row, so turning 38 into 37 fails while the old 37 is still there.
-- A deferrable one (left on immediate) is checked once the whole statement has finished instead, so
-- 2 jumps still can never end up sharing a number. Drizzle's schema builder can't say deferrable,
-- which is why this is hand-written. 1 ALTER TABLE, so the drop & the re-add happen together.
ALTER TABLE "jumps" DROP CONSTRAINT "jumps_user_number_unique", ADD CONSTRAINT "jumps_user_number_unique" UNIQUE ("user_id", "jump_number") DEFERRABLE INITIALLY IMMEDIATE;
