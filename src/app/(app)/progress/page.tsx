import type { Metadata } from 'next'
import { recordSignOffAction, removeSignOffAction } from '~/app/(app)/progress/actions'
import { EmptyState, PageHeader, Section, TextLink } from '~/components/Primitives'
import { ProgressRoute, RequirementMark } from '~/components/ProgressRoute'
import { type GradeCode, gradeSignOffs, gradeTargets, licenceRoute, outstandingRequirements } from '~/domain/progression'
import type { SignOff } from '~/domain/qualification'
import { tally, totalFreefallSeconds } from '~/domain/logbook-insights'
import { formatDate, formatDuration, pluralise } from '~/lib/format'
import { type LogbookView, loadLogbook, progressionSnapshotFor, signedOnJumpText, totalJumpCount } from '~/lib/logbook-view'

export const metadata: Metadata = { title: 'Progress' }

// personal milestones, separate from licences. The freefall steps line up with the FAI certificates
// (B: 30 min, C: 1 h, D: 3 h) from Operations Manual Section 2 para 3.
const milestoneSettings = {
  jumps: [25, 50, 100, 200, 500, 1000, 2000],
  freefallMinutes: [{ minutes: 30, note: 'FAI B certificate time' }, { minutes: 60, note: 'FAI C certificate time' }, { minutes: 180, note: 'FAI D certificate time' }, { minutes: 600, note: '' }],
  dropZones: [3, 5, 10, 20],
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>

export default async function ProgressPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams
  const signOffMessage = signOffStatusMessage(String((Array.isArray(params.signoff) ? params.signoff[0] : params.signoff) ?? ''))
  const view = await loadLogbook()
  const snapshot = progressionSnapshotFor(view)
  const route = licenceRoute(snapshot)
  const nextTarget = route.find((target) => !target.achieved)
  const isRecorded = snapshot.licence !== null
  const gradesNeedingSignOff = nextTarget
    ? outstandingRequirements(nextTarget)
        .map((requirement) => requirement.label)
        .filter((label): label is GradeCode => label in gradeSignOffs)
    : []

  return (
    <>
      <PageHeader
        title="Progress"
        lede={
          isRecorded
            ? `You hold ${snapshot.licence === 'student' ? 'no licence yet' : `an ${snapshot.licence} licence`}.${nextTarget ? ` Next on the route: ${nextTarget.name}.` : ''}`
            : 'Jump counts are worked out from your logbook. Licences & grades come from your licence card, so record them in Settings.'
        }
      />

      <div className="grid gap-x-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div>
          <Section title="Your route">
            <ProgressRoute route={route} />
          </Section>
          <div id="sign-offs">
            {signOffMessage ? (
              <p role="status" className={`mb-6 rounded-control px-4 py-3 font-bold ${signOffMessage.isProblem ? 'bg-caution-soft text-caution' : 'bg-haze'}`}>
                {signOffMessage.text}
              </p>
            ) : null}
            {gradesNeedingSignOff.map((grade) => (
              <SignOffChecklist key={grade} grade={grade} view={view} />
            ))}
          </div>
        </div>
        <div>
          <Section title="Discipline grades" description="The stamps in your licence. Each is signed off by an Advanced Instructor once you've trained.">
            <ul className="flex flex-col gap-5">
              {gradeTargets(snapshot).map((grade) => {
                const outstanding = outstandingRequirements(grade)
                return (
                  <li key={grade.code} className="grid grid-cols-[3.5rem_1fr] gap-x-3">
                    <span className="text-title font-bold">{grade.code}</span>
                    <div>
                      <p>{grade.name}</p>
                      <p className={`text-meta ${grade.achieved ? 'font-bold text-ink' : 'text-ink-soft'}`}>
                        {grade.achieved ? 'Held' : outstanding.length === 0 ? 'Ready to train for' : `Needs ${outstanding.map((requirement) => requirement.label).join(', ')}`}
                      </p>
                    </div>
                  </li>
                )
              })}
            </ul>
          </Section>
          <Milestones view={view} />
          <Section title="Your own goals">
            {view.previewOnly.customGoals.length > 0 ? (
              <ul className="flex flex-col gap-3">
                {view.previewOnly.customGoals.map((goal) => (
                  <li key={goal.label} className="grid grid-cols-[1.5rem_1fr] gap-x-2">
                    <RequirementMark met={goal.done} />
                    <span className={goal.done ? 'text-ink-soft' : 'font-bold'}>{goal.label}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No goals yet">Goals you set yourself will live here once they can be saved.</EmptyState>
            )}
          </Section>
        </div>
      </div>

      <p className="mt-20 max-w-[44rem] text-meta text-ink-soft">
        Requirements follow the British Skydiving Operations Manual, Section 2, & the B licence application form (Form 190B). Your chief instructor has the final word. Spotted
        something out of date? It lives in one file: <code>src/domain/progression.ts</code>.
      </p>
    </>
  )
}

const signOffProblemMessages: Record<string, string> = {
  duplicate: 'That item is already signed off.',
  invalid: 'Check the date & jump number, then try again.',
  'needs-a-date': 'Give the date it was signed, or the number of the jump it was signed on.',
  'jump-not-found': "There's no jump with that number in your logbook.",
  'not-found': "That sign-off doesn't exist any more.",
}

const signOffDoneMessages: Record<string, string> = {
  recorded: 'Signed off.',
  removed: 'Sign-off removed.',
}

// the actions send back a short code instead of a sentence, so nobody can put made-up text on this page via the URL
function signOffStatusMessage(status: string): { text: string; isProblem: boolean } | null {
  if (status in signOffProblemMessages) return { text: signOffProblemMessages[status], isProblem: true }
  if (status in signOffDoneMessages) return { text: signOffDoneMessages[status], isProblem: false }
  return null
}

function signedLine(view: LogbookView, signOff: SignOff): string {
  const onJump = signedOnJumpText(view, signOff.jumpId)
  return `Signed ${formatDate(signOff.signedOn)}${signOff.signedBy ? ` by ${signOff.signedBy}` : ''}${onJump ? ` on ${onJump}` : ''}.`
}

// each item opens a plain <details>, so ticking off & undoing work before any JavaScript loads, like tag editing
function SignOffChecklist({ grade, view }: { grade: GradeCode; view: LogbookView }) {
  const signOffsByKey = new Map(view.signOffs.filter((signOff) => signOff.qualificationCode === grade).map((signOff) => [signOff.itemKey, signOff]))
  return (
    <Section title={`${grade} sign-offs`} description="Tick each item off as an instructor signs it in your logbook.">
      <ul className="flex flex-col gap-2">
        {(gradeSignOffs[grade] ?? []).map((item) => {
          const signOff = signOffsByKey.get(item.key)
          return (
            <li key={item.key} className="grid grid-cols-[1.5rem_1fr] gap-x-2">
              <RequirementMark met={signOff !== undefined} />
              <details className="group">
                <summary className="flex cursor-pointer list-none items-baseline justify-between gap-4 rounded-control hover:bg-haze [&::-webkit-details-marker]:hidden">
                  <span>
                    <span className={signOff ? 'text-ink-soft' : ''}>{item.label}</span>
                    {signOff ? <span className="block text-meta text-ink-soft">{signedLine(view, signOff)}</span> : null}
                  </span>
                  <span className="shrink-0 text-meta font-bold text-ink-soft underline decoration-2 underline-offset-4 group-open:no-underline">
                    <span className="group-open:hidden">{signOff ? 'Undo' : 'Tick off'}</span>
                    <span className="hidden group-open:inline">Close</span>
                  </span>
                </summary>
                <div className="mt-2 mb-3 rounded-panel bg-haze p-4 [&_input]:bg-paper">
                  {signOff ? (
                    <form action={removeSignOffAction.bind(null, signOff.id)}>
                      <button type="submit" className="min-h-[3.25rem] rounded-control bg-paper px-5 font-bold hover:bg-haze-strong">
                        Remove this sign-off
                      </button>
                    </form>
                  ) : (
                    <form action={recordSignOffAction.bind(null, grade, item.key)} className="grid gap-3 sm:grid-cols-3 sm:items-end">
                      <label>
                        <span className="mb-1.5 block text-meta text-ink-soft">Signed on</span>
                        <input type="date" name="signedOn" defaultValue={view.today} max={view.today} />
                      </label>
                      <label>
                        <span className="mb-1.5 block text-meta text-ink-soft">Jump number</span>
                        <input type="number" name="jumpNumber" min={1} inputMode="numeric" />
                      </label>
                      <label>
                        <span className="mb-1.5 block text-meta text-ink-soft">Signed by</span>
                        <input type="text" name="signedBy" maxLength={80} autoComplete="off" />
                      </label>
                      <p className="text-meta text-ink-soft sm:col-span-3">Lost the date? Clear it & give the jump number, & that jump's date is used.</p>
                      <button type="submit" className="min-h-[3.25rem] rounded-control bg-ink px-5 font-bold text-paper hover:bg-ink-soft sm:col-span-3 sm:justify-self-start">
                        Mark as signed
                      </button>
                    </form>
                  )}
                </div>
              </details>
            </li>
          )
        })}
      </ul>
    </Section>
  )
}

function nextAbove(steps: readonly number[], current: number): number | null {
  return steps.find((step) => step > current) ?? null
}

function Milestones({ view }: { view: LogbookView }) {
  const totalJumps = totalJumpCount(view.jumps)
  const freefallMinutes = Math.floor(totalFreefallSeconds(view.jumps) / 60)
  const dropZoneCount = tally(view.jumps, (jump) => jump.dropZoneId).size
  const nextJumps = nextAbove(milestoneSettings.jumps, totalJumps)
  const nextFreefall = milestoneSettings.freefallMinutes.find((step) => step.minutes > freefallMinutes) ?? null
  const nextDropZones = nextAbove(milestoneSettings.dropZones, dropZoneCount)

  const milestones = [
    nextJumps ? { label: `${nextJumps} jumps`, current: totalJumps, target: nextJumps, note: `${pluralise(nextJumps - totalJumps, 'jump')} to go` } : null,
    nextFreefall
      ? { label: `${formatDuration(nextFreefall.minutes * 60)} of freefall`, current: freefallMinutes, target: nextFreefall.minutes, note: nextFreefall.note || `${formatDuration(freefallMinutes * 60)} so far` }
      : null,
    nextDropZones ? { label: `${nextDropZones} drop zones`, current: dropZoneCount, target: nextDropZones, note: `${dropZoneCount} so far` } : null,
  ].filter((milestone) => milestone !== null)

  return (
    <Section title="Milestones">
      <ul className="flex flex-col gap-6">
        {milestones.map((milestone) => (
          <li key={milestone.label}>
            <div className="flex items-baseline justify-between gap-4">
              <span className="font-bold">{milestone.label}</span>
              <span className="text-meta text-ink-soft">{milestone.note}</span>
            </div>
            <div className="mt-2 h-2 rounded-full bg-haze">
              <div className="h-2 rounded-full bg-ink" style={{ width: `${Math.min(100, (milestone.current / milestone.target) * 100)}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </Section>
  )
}
