const gearMessages: Record<string, { text: string; isProblem: boolean }> = {
  added: { text: 'Added to your gear.', isProblem: false },
  updated: { text: 'Saved.', isProblem: false },
  retired: { text: 'Retired. It stays on your past jumps and leaves the jump form.', isProblem: false },
  restored: { text: 'Back in use.', isProblem: false },
  deleted: { text: 'Deleted and taken off its jumps.', isProblem: false },
  invalid: { text: "Check the details: sizes are whole numbers from 50 to 400 ft², and dates can't be in the future.", isProblem: true },
  'not-found': { text: "That piece of gear doesn't exist any more.", isProblem: true },
}

export function GearStatus({ status }: { status: string }) {
  const message = gearMessages[status]
  if (!message) return null
  return (
    <p
      role="status"
      className={`mt-6 max-w-[44rem] rounded-control border px-4 py-3 font-semibold ${
        message.isProblem ? 'border-caution/35 bg-caution-soft text-caution' : 'border-line bg-haze text-ink'
      }`}
    >
      {message.text}
    </p>
  )
}
