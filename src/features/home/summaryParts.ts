import type { Device } from '../../lib/device'
import type { DisplaySettings } from '../settings/settingsApi'

/** The parts of Home's daily summary a device can hide (Settings → Home screen). Countdowns have their own setting. */
export const SUMMARY_PARTS = [
  { id: 'next', label: 'Up next' },
  { id: 'today', label: "Today's timeline" },
  { id: 'chores', label: 'Chores' },
  { id: 'dinner', label: 'Dinner' },
  { id: 'grocery', label: 'Grocery list' },
  { id: 'ahead', label: 'Coming up' },
] as const

export type SummaryPart = (typeof SUMMARY_PARTS)[number]['id']

const KNOWN = new Set<string>(SUMMARY_PARTS.map((p) => p.id))

/** What this kind of device hides from the summary (nothing unless set). Unknown names are ignored. */
export function summaryHiddenFor(s: Pick<DisplaySettings, 'summaryHidden'>, device: Device): ReadonlySet<SummaryPart> {
  return new Set((s.summaryHidden?.[device] ?? []).filter((id): id is SummaryPart => KNOWN.has(id)))
}
