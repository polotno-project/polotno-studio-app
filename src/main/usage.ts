import { app, net, session } from 'electron'
import logger from 'electron-log/main'
import { readSetting, writeSetting } from './agents/settings'
import { hasMcpToken } from './mcp/token'
import { dueUsageEvents, type UsageState } from './usage-events'

// Counts active installs in Plausible: app version and OS, nothing about the
// user or their designs. A build without MAIN_VITE_PLAUSIBLE_DOMAIN (local/dev)
// reports nothing.

const log = logger.create({ logId: 'usage' })
log.transports.file.fileName = 'usage.log'

async function send(domain: string, name: string): Promise<void> {
  const response = await net.fetch('https://plausible.io/api/event', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      // Plausible reads the OS from it. Without the app and Electron tokens it
      // is a plain Chrome one, which bot filtering has no reason to reject.
      'User-Agent': session.defaultSession
        .getUserAgent()
        .replace(/ (?!Mozilla|AppleWebKit|Chrome|Safari)[\w.-]+\/[\w.-]+/g, '')
    },
    body: JSON.stringify({
      domain,
      name,
      url: `https://${domain}/`,
      props: { version: app.getVersion(), os: process.platform }
    }),
    signal: AbortSignal.timeout(15_000)
  })
  // Plausible answers 202 even to an event it throws away.
  if (!response.ok || response.headers.has('x-plausible-dropped')) {
    throw new Error(`Plausible did not record "${name}" (HTTP ${response.status})`)
  }
}

// Call before the MCP server starts: it creates the token that tells an
// install updated from an older version apart from a new one.
export function initUsage(): void {
  const domain = import.meta.env.MAIN_VITE_PLAUSIBLE_DOMAIN
  if (!domain) return

  const updated = hasMcpToken()
  let state: UsageState | undefined
  let reporting = false

  const report = async (): Promise<void> => {
    if (reporting) return
    reporting = true
    try {
      if (!state) {
        const saved = await readSetting<UsageState>('usage')
        state = { ...saved, install: saved.install ?? (updated ? 'reported' : 'due') }
        // Saved before sending: after an offline first launch, the next one
        // must still know this install is new.
        await writeSetting('usage', state)
      }
      for (const event of dueUsageEvents(state, new Date())) {
        await send(domain, event.name)
        state = { ...state, ...event.reported }
        await writeSetting('usage', state)
      }
    } catch (error) {
      // Usually offline. What is still due goes out on a later focus.
      log.warn(error)
    } finally {
      reporting = false
    }
  }

  // Focus rather than launch or a timer: an app left open for days counts on
  // the days someone uses it, and one idling in the background does not.
  app.on('browser-window-focus', () => void report())
}
