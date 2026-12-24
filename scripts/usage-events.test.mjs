// Run: node --test scripts/usage-events.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dueUsageEvents } from '../src/main/usage-events.ts'

// Opens the app at each time, with every event delivered; returns what was sent.
// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function sentAt(times, install = 'reported') {
  let state = { install }
  return times.map((time) => {
    const events = dueUsageEvents(state, new Date(time))
    for (const event of events) state = { ...state, ...event.reported }
    return events.map((event) => event.name)
  })
}

test('a new install is counted once, an updated one never', () => {
  const times = ['2026-12-24T10:00:00Z', '2026-12-25T10:00:00Z']
  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  const count = (install) =>
    sentAt(times, install)
      .flat()
      .filter((name) => name === 'New install').length
  assert.equal(count('due'), 1)
  assert.equal(count('reported'), 0)
})

test('each period is counted once, with weeks starting on Monday', () => {
  assert.deepEqual(
    sentAt([
      '2026-12-24T10:00:00Z', // Thursday
      '2026-12-24T23:59:00Z',
      '2026-12-27T10:00:00Z', // Sunday
      '2026-12-28T00:00:00Z', // Monday
      '2027-01-01T10:00:00Z' // Friday of the same week, new month
    ]),
    [
      ['Daily active', 'Weekly active', 'Monthly active'],
      [],
      ['Daily active'],
      ['Daily active', 'Weekly active'],
      ['Daily active', 'Monthly active']
    ]
  )
})
