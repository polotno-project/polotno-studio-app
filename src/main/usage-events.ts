// Which usage events an install still owes. Plausible forgets a visitor every
// day, so its own weekly and monthly uniques count someone once per active day.
// Each install remembers what it already reported and sends every event at most
// once per period: the event totals are the number of active installs, and no
// ID ever leaves the computer.

export interface UsageState {
  install: 'due' | 'reported'
  day?: string
  week?: string
  month?: string
}

export interface UsageEvent {
  name: string
  /** What to merge into the state once the event is recorded. */
  reported: Partial<UsageState>
}

// UTC, so that an event falls in the period it is named after for every user.
// The Plausible site's timezone must be UTC too.
export function dueUsageEvents(state: UsageState, now: Date): UsageEvent[] {
  const day = now.toISOString().slice(0, 10)
  const monday = new Date(now)
  monday.setUTCDate(now.getUTCDate() - ((now.getUTCDay() + 6) % 7))
  const week = monday.toISOString().slice(0, 10)
  const month = day.slice(0, 7)

  const events: UsageEvent[] = []
  if (state.install === 'due') {
    events.push({ name: 'New install', reported: { install: 'reported' } })
  }
  if (state.day !== day) events.push({ name: 'Daily active', reported: { day } })
  if (state.week !== week) events.push({ name: 'Weekly active', reported: { week } })
  if (state.month !== month) events.push({ name: 'Monthly active', reported: { month } })
  return events
}
