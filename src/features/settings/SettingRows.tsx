import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import './range.css'
import { Select } from '../../components/Select'

export function SettingsSection({ title, id, children }: { title: string; id?: string; children: ReactNode }) {
  return (
    <section className="settings-section" aria-label={title} id={id}>
      <h2>{title}</h2>
      <div className="settings-rows">{children}</div>
    </section>
  )
}

export function ToggleRow({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  const id = useId()
  return (
    <div className="setting-row">
      <label htmlFor={id} className="setting-row__label">
        {label}
        {hint && <span className="setting-row__hint">{hint}</span>}
      </label>
      <input id={id} type="checkbox" role="switch" className="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </div>
  )
}

export function SelectRow<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
}) {
  const id = useId()
  return (
    <div className="setting-row">
      <label htmlFor={id} className="setting-row__label">
        {label}
      </label>
      <Select
        id={id}
        value={String(value)}
        onChange={(v) => {
          const picked = options.find((o) => String(o.value) === v)
          if (picked) onChange(picked.value)
        }}
        options={options.map((o) => ({ value: String(o.value), label: o.label }))}
      />
    </div>
  )
}

/**
 * A slider from min to 100. It shows the value as it moves and saves once it stops
 * (not on every step), then calls onCommit: a volume slider plays a sample there.
 */
export function RangeRow({
  label,
  hint,
  value,
  min = 0,
  step = 5,
  format = (v) => `${v}%`,
  onCommit,
}: {
  label: string
  hint?: string
  value: number
  min?: number
  step?: number
  format?: (v: number) => string
  onCommit: (v: number) => void
}) {
  const id = useId()
  const [draft, setDraft] = useState(value)
  const [shown, setShown] = useState(value)
  // A change from elsewhere (another screen) moves the slider too.
  if (value !== shown) {
    setShown(value)
    setDraft(value)
  }
  const commit = useRef(onCommit)
  useEffect(() => {
    commit.current = onCommit
  })
  useEffect(() => {
    if (draft === value) return
    const t = setTimeout(() => commit.current(draft), RANGE_SETTLE_MS)
    return () => clearTimeout(t)
  }, [draft, value])
  return (
    <div className="setting-row">
      <label htmlFor={id} className="setting-row__label">
        {label}
        {hint && <span className="setting-row__hint">{hint}</span>}
      </label>
      <div className="range-row">
        <input
          id={id}
          type="range"
          className="range"
          min={min}
          max={100}
          step={step}
          value={draft}
          aria-valuetext={format(draft)}
          style={{ '--fill': `${((draft - min) / (100 - min)) * 100}%` } as CSSProperties}
          onChange={(e) => setDraft(Number(e.target.value))}
        />
        <output htmlFor={id} className="range-row__value">
          {format(draft)}
        </output>
      </div>
    </div>
  )
}

/** How long a slider has to rest before its value is saved. */
export const RANGE_SETTLE_MS = 400

/** A text field that saves when you leave it (or press Enter), not on every keystroke. */
export function TextRow({ label, value, placeholder, maxLength, onSave }: { label: string; value: string; placeholder?: string; maxLength?: number; onSave: (v: string) => void }) {
  const id = useId()
  const [draft, setDraft] = useState(value)
  const [seen, setSeen] = useState(value)
  if (value !== seen) {
    setSeen(value)
    setDraft(value)
  }
  const commit = () => {
    const v = draft.trim()
    if (v !== value) onSave(v)
  }
  return (
    <div className="setting-row">
      <label htmlFor={id} className="setting-row__label">
        {label}
      </label>
      <input
        id={id}
        value={draft}
        placeholder={placeholder}
        maxLength={maxLength}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
      />
    </div>
  )
}
