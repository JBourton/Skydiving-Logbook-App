import Link from 'next/link'
import type { ComponentProps, ReactNode } from 'react'

export function PageHeader({
  title,
  kicker,
  lede,
  children,
}: {
  title: string
  kicker?: string
  lede?: ReactNode
  children?: ReactNode
}) {
  return (
    <header className="flex flex-col gap-5 border-b border-line pt-8 pb-7 md:flex-row md:items-end md:justify-between md:pt-12">
      <div className="max-w-[42rem]">
        {kicker ? <p className="mb-2 font-ledger text-meta text-margin-rule">{kicker}</p> : null}
        <h1 className="font-serif text-heading md:text-display">{title}</h1>
        {lede ? <p className="mt-3 max-w-[38rem] text-body text-ink-soft">{lede}</p> : null}
      </div>
      {children ? <div className="flex flex-wrap items-center gap-3">{children}</div> : null}
    </header>
  )
}

export function Section({
  title,
  description,
  action,
  children,
  id,
}: {
  title: string
  description?: ReactNode
  action?: ReactNode
  children: ReactNode
  id?: string
}) {
  return (
    <section id={id} aria-labelledby={id ? `${id}-title` : undefined} className="mt-10 md:mt-14">
      <div className="flex items-baseline justify-between gap-4 border-b border-line pb-2.5">
        <h2 id={id ? `${id}-title` : undefined} className="font-serif text-title font-semibold text-ink">
          {title}
        </h2>
        {action ? <div className="shrink-0 text-meta">{action}</div> : null}
      </div>
      {description ? <p className="mt-2 max-w-[42rem] text-meta text-ink-soft">{description}</p> : null}
      <div className="mt-5">{children}</div>
    </section>
  )
}

const buttonStyles = {
  primary: 'bg-ink text-paper border border-ink hover:bg-ink-soft hover:border-ink-soft',
  quiet: 'bg-paper text-ink border border-line hover:border-ink hover:bg-haze',
}

const buttonBase =
  'inline-flex min-h-12 items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-control px-5 text-body font-semibold transition-colors duration-150 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-45'

export function ButtonLink({
  variant = 'primary',
  className = '',
  ...linkProps
}: ComponentProps<typeof Link> & { variant?: keyof typeof buttonStyles }) {
  return <Link {...linkProps} className={`${buttonBase} ${buttonStyles[variant]} ${className}`} />
}

export function Button({
  variant = 'primary',
  className = '',
  ...buttonProps
}: ComponentProps<'button'> & { variant?: keyof typeof buttonStyles }) {
  return <button {...buttonProps} className={`${buttonBase} ${buttonStyles[variant]} ${className}`} />
}

export function TextLink({ className = '', ...linkProps }: ComponentProps<typeof Link>) {
  return (
    <Link
      {...linkProps}
      className={`font-semibold text-ink underline decoration-1.5 underline-offset-4 decoration-line transition-colors hover:decoration-margin-rule ${className}`}
    />
  )
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-panel border border-line bg-haze px-6 py-7 md:px-8">
      <p className="font-serif text-title font-semibold text-ink">{title}</p>
      {children ? <div className="mt-2 max-w-[38rem] text-ink-soft">{children}</div> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  )
}

/** Zero-pill metadata tags rendered as clean unboxed typographic annotations. */
export function TagChips({ names }: { names: readonly string[] }) {
  if (names.length === 0) return null
  return (
    <span className="font-ledger text-meta text-ink-soft" aria-label="Tags">
      {names.join(' · ')}
    </span>
  )
}

/** Ruled label-over-value ledger readout with tabular monospace figures. */
export function Readout({ items, columns = 2 }: { items: ReadonlyArray<{ label: string; value: ReactNode; hint?: ReactNode }>; columns?: 2 | 3 }) {
  return (
    <dl className={`grid grid-cols-2 gap-x-6 gap-y-5 ${columns === 3 ? 'sm:grid-cols-3' : ''}`}>
      {items.map((item) => (
        <div key={item.label} className="border-b border-line/70 pb-3">
          <dt className="text-meta text-ink-soft">{item.label}</dt>
          <dd className="mt-1 font-ledger text-title font-semibold text-ink">{item.value}</dd>
          {item.hint ? <dd className="mt-0.5 text-meta text-ink-soft">{item.hint}</dd> : null}
        </div>
      ))}
    </dl>
  )
}
