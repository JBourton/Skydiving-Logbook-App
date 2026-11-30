# ADR 0003: Progression Tables

- **Status:** Accepted
- **Date:** 2026-12-01 (proposed 2026-11-30)
- **Decider:** Project maintainer

## Context

Three parts of the app depend on which British Skydiving licence and grades the jumper holds: the licence route on the Progress page, the currency countdown on Today, and the minimum opening height used by the deploy-altitude warning. At the moment that information only exists as sample data in demo mode (`getPreviewOnlyData().profile`). With real data there is nowhere to store it, so the app either asks the jumper to record a licence it can't save, or assumes an A licence.

Three kinds of fact need storing:

- **Licences** (A to D): which ones are held, and the date each was issued.
- **Grades** (JM1, CT1, FS1 and so on): which ones are held, when, and who signed them off.
- **Sign-off progress** for grades still in training: each checklist item an instructor has signed, such as JM1's "spot correctly from at least 10,000 ft", with the date and who signed it.

The forces at play:

- **The rules depend on the licence held at the time.** The minimum opening height is 3,000 ft for B licence and below and 2,500 ft from C licence (Operations Manual Section 8). A logbook therefore needs history, not just today's licence.
- **British Skydiving restructures grades.** The Canopy Handling grades have already been replaced by Canopy Training, and canopy piloting now sits in CT3 and CT4. Grade codes must be cheap to add.
- **The requirements already live in code.** `src/domain/progression.ts` holds the licence route, grade prerequisites and sign-off checklists, versioned and tested with the code that applies them.
- **Awards happen on the ground.** Licences and grades are awarded by instructors, not on a jump, although a sign-off is often tied to a particular jump.
- **Neon's HTTP driver can't run interactive transactions**, so each write has to stand on its own.
- **Every user-owned row has `user_id`** (AGENTS.md, hard rule 2).

## Decision

Add two tables in migration 0002, behind one new port.

```mermaid
erDiagram
    users ||--o{ jumps : logs
    users ||--o{ qualifications : holds
    users ||--o{ sign_offs : "has had signed"
    jumps |o--o{ qualifications : "awarded on"
    jumps |o--o{ sign_offs : "signed on"

    qualifications {
        uuid id PK
        uuid user_id FK
        qualification_kind kind "licence or grade"
        text code "A to D, or JM1, CT1 and so on"
        date awarded_on
        text awarded_by "optional"
        uuid jump_id FK "optional"
        timestamptz created_at
    }
    sign_offs {
        uuid id PK
        uuid user_id FK
        text qualification_code "the grade it counts towards"
        text item_key "stable key from the domain checklist"
        date signed_on
        text signed_by "optional"
        uuid jump_id FK "optional"
        timestamptz created_at
    }
```

### `qualifications`: one row per licence or grade held

- `kind` is a new enum, `qualification_kind` (`licence`, `grade`). It's stored rather than worked out from the code, so the unique rule and the queries stay simple.
- `code` is text (`A` to `D`, or `JM1`, `CT1`...), checked against the domain's list at the app boundary instead of by a database enum.
- **There is no `student` row.** Nobody is awarded student status, so recording one would mean inventing a date for something that was never issued. A jumper with no licence row is a student, and `currentLicence()` returns `'student'` for them, which applies the strictest rules the app knows (1-month currency, 3,000 ft minimum opening). Erring towards the stricter rules is the right way round for a safety-adjacent default.
- `awarded_on` is a calendar date, like `jumps.date`, and it is required. A qualification without a date can't be used to judge an old jump, which is half the reason the table exists, so the date is part of what it means to record one.
- **Where the exact award date isn't known, the date of the jump it was signed on stands in for it.** Paper logbooks record sign-offs against a jump, so that date is nearly always recoverable from the very logbook this app digitises. The Settings form will fill `awarded_on` from the linked jump when one is chosen, and the date stays editable for when the real one turns up.
- `awarded_by` is free text, like `jumps.authoriser`.
- `jump_id` optionally points at the sign-off jump, with `ON DELETE SET NULL`.
- Unique on `(user_id, kind, code)`, because a licence or grade is only held once.

### `sign_offs`: one row per checklist item an instructor has signed

- `qualification_code` is the grade the item counts towards, and `item_key` is a stable key from the domain checklist, such as `jm1-spotting`.
- `qualification_code` is deliberately **not** a foreign key to `qualifications`. Items are signed while working towards a grade, which is exactly when the grade isn't held yet, so a foreign key would reject every row that matters. Both it and `item_key` are validated at the app boundary against the domain's grade list and that grade's item keys.
- `signed_on`, `signed_by` and an optional `jump_id` mirror `qualifications`.
- Unique on `(user_id, qualification_code, item_key)`, because an item is signed once.

### Around the tables

- **Domain:** `Qualification` and `SignOff` types, plus three licence readings. `recordedLicence()` returns the highest licence recorded, or null when none is, which is how the UI tells "nothing recorded yet" apart from a confirmed student. `currentLicence()` is the same thing defaulted to `'student'`, and is what the rules are judged by. `licenceOn(date)` is the licence held on a given day, for judging an old jump by the rules that applied to it. The sign-off checklists in `gradeSignOffs` gain stable keys instead of being referred to by their position in a list.
- **Prerequisites warn, they never block.** The instructor who signs the card is the authority, and a logbook is often behind them, so the domain reports what it can see is missing and the app records the award anyway. Duplicates are the exception and are still refused, because a second row for the same licence is a data-integrity problem rather than a judgement call.
- **Port:** a `ProgressionRepository` that lists, records and removes qualifications and sign-offs, with in-memory and Drizzle adapters checked by shared contract tests. Recording one that already exists is refused, the same way a duplicate tag name is. Corrections are a remove followed by a record.
- **App:** the "Licence & grades" section in Settings becomes a form, the Progress page's sign-off checklists get tick boxes, and `profile` leaves `getPreviewOnlyData()`. Where no licence is recorded, Today shows a prompt to add one in Settings rather than a red lapsed-currency warning, because red is reserved for safety and "I haven't told the app yet" isn't a safety problem.

### What this decision does not change yet

`licenceOn(date)` is built and tested now, but the deploy-altitude warning keeps reading one licence for the whole logbook through `licenceForRules()`. Judging each jump by the licence held on its own date is a separate change, listed in the roadmap, because it touches every page that shows a warning and is easier to review on its own.

## Consequences

### Positive

- The licence route, currency countdown and sign-off checklists work on real data.
- Because every award is dated, each jump can be judged by the rules that applied on its date (the deploy-warning follow-up in the roadmap), and the year in review can say "CT1 in July".
- A new grade, say WS1, is a code change with no migration, because codes are text checked by the domain rather than a database enum.
- The rules stay in code. The database only records what happened.

### Negative

- Two more tables and a port to maintain.
- Postgres won't reject a mistyped code on its own. The Zod schema at the app boundary and the domain's list of codes guard against that instead.
- Checklist item keys become a contract: renaming a key strands the sign-offs recorded under it, so keys must never change once used. That's the same rule as tag canonical keys.
- Renaming a grade is not free, even though adding one is. Rows already recorded under the old code would need a data migration (an `UPDATE` of the existing rows) or an alias map in the domain that reads the old code as the new one. British Skydiving has renamed grades before, so this is a real cost rather than a theoretical one. It's still cheaper than a database enum, where the rename needs a migration *and* Postgres makes dropping the old value awkward.
- A date borrowed from the sign-off jump can only be on or before the real award date, because a licence or grade is issued after the jump that earned it. `licenceOn()` may therefore credit an award a few days early. For opening heights that only matters for the C licence, whose minimum drops to 2,500 ft, and the real date replaces the borrowed one whenever it turns up.
- No licence recorded is treated as student, so a jumper who hasn't got round to entering their licence sees the strictest currency window until they do. The prompt on Today is what stops that reading as a fault.

### Neutral

- One new enum and two new tables, each with a foreign key to `users` and an optional one to `jumps`. The migration only adds, so it's safe to run on existing data.

## Alternatives considered

- **Columns on `users`** (a `licence` enum and a `grades` text array). Simplest, but it has no dates, no record of who signed and no sign-off progress, so there's no history and no way to judge old jumps by the rules of their day. Rejected.
- **Progression tags on jumps** (a jump tagged "FS1 sign-off"). No new tables, but licences are awarded on the ground, tags can be renamed or retired by the user, and a tag can't record who signed it. Rejected.
- **One `progression_events` table** holding licences, grades and sign-offs together. Flexible, but it mixes three kinds of fact with different uniqueness rules, which would need partial unique indexes and extra checks in code. Rejected for clarity, although it's a reasonable fallback if more kinds of event appear.
- **Database enums for the codes.** Postgres would reject invalid codes, but every grade rename or addition would need a migration, and Postgres can't easily drop an enum value. Rejected.
- **A `student` qualification row**, so student status is recorded like any other. It would make "nothing recorded" and "confirmed student" the same shape, but it means storing an award that was never made, with a date nobody has. Rejected in favour of the absence of a row meaning student, with `recordedLicence()` keeping the two cases apart where the UI needs them.
- **A nullable `awarded_on`** for awards whose date has been lost. It's honest about not knowing, but `licenceOn()` would then have to treat an undated licence as either held since the logbook began, which is lenient about low openings, or never held, which flags pulls that were legal at the time. Neither is safe to guess, so the date stays required and the sign-off jump supplies it. Rejected.
- **Enforcing prerequisites in the database or the port**, so a grade can't be recorded before the licence it needs. Rejected, because the logbook is a record of what happened, not a gatekeeper. A half-digitised logbook would fail checks that real life passed.
- **A table of requirements**, with the Operations Manual rules held as rows instead of code. Rejected, because the rules change together with the code that applies them and are reviewed and tested there. Rows in a database would be neither.

## Not part of this decision

- Your own goals, which stay sample data for now.
- Instructor ratings, such as coach and instructor, and their renewals.
- FAI certificates, which can be worked out from jump counts and freefall time.
- AFF levels and student categories, which are tags today.

## References

- British Skydiving Operations Manual, Section 2 (licences and grades) and Section 8 (minimum opening heights).
- British Skydiving Form 190B (B licence application).
- [ADR 0001: Ports and adapters](0001-ports-and-adapters.md).
