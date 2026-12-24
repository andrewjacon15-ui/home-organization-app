import { describe, expect, it } from 'vitest'
import type { CalendarEvent } from '../../types'
import { groupByDay, stillGoing } from './events'

const allDay = (id: string, startDate: string, endDate: string): CalendarEvent => ({
  id,
  source: 'manual',
  sourceUserId: 'a',
  title: id,
  allDay: true,
  startDate,
  endDate,
  start: new Date(`${startDate}T00:00:00`),
  end: new Date(`${endDate}T00:00:00`),
})

describe('events that began long before the days on screen', () => {
  it('still show while they last (a month-long visit that started three weeks ago)', () => {
    const recent = [allDay('dentist', '2026-12-22', '2026-12-23')]
    const older = [allDay('grandma', '2026-12-04', '2027-01-03'), allDay('dentist', '2026-12-22', '2026-12-23')]
    const events = stillGoing(recent, older)
    expect(events.map((e) => e.id)).toEqual(['dentist', 'grandma'])
    expect(groupByDay(events, ['2026-12-20'])['2026-12-20'].map((e) => e.id)).toEqual(['grandma'])
  })
})
