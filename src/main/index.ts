import { app, session } from 'electron'
import { electronApp, optimizer } from '@electron-toolkit/utils'
import { createEditorWindow, getEditorWindow } from './window'
import { installAppMenu } from './menu'
import { registerIpcHandlers } from './ipc'
import { collectOpenablePaths, requestOpenPath } from './open-files'
import { initBridgeRouter } from './bridge-router'
import { startMcpServer, stopMcpServer } from './mcp/launcher'
import { shutdownAgents } from './agents'
import { runCli } from './cli'
import { initUpdater } from './updater'
import { migrateDraftsToLibrary, watchLibrary } from './library'
import { initSentry } from './sentry'
import { initUsage } from './usage'
import { registerBackgroundHostScheme } from './background-host'

// Headless CLI subcommands (stage 3) branch before any window or lock exists,
// so the GUI path and the CLI path never fight.
// electron-builder's AppImage launcher prepends --no-sandbox when user
// namespaces are blocked (stock Ubuntu 24.04); Chromium has already read it,
// so drop it or `render`/`lint` would not be recognized.
const cliArgs = process.argv.slice(app.isPackaged ? 1 : 2).filter((arg) => arg !== '--no-sandbox')
const CLI_COMMANDS = new Set(['render', 'lint'])

if (CLI_COMMANDS.has(cliArgs[0])) {
  runCli(cliArgs)
} else if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  initSentry()
  initUsage()
  registerBackgroundHostScheme()

  // macOS delivers double-clicked files via open-file (possibly before ready).
  app.on('open-file', (event, filePath) => {
    event.preventDefault()
    requestOpenPath(filePath)
  })

  app.on('second-instance', (_event, argv) => {
    const win = getEditorWindow()
    if (win) {
      if (win.isMinimized()) win.restore()
      win.focus()
    }
    for (const filePath of collectOpenablePaths(argv.slice(1))) {
      requestOpenPath(filePath)
    }
  })

  app.whenReady().then(() => {
    electronApp.setAppUserModelId('com.polotno.app')
    app.on('browser-window-created', (_, window) => optimizer.watchWindowShortcuts(window))
    // Exports are browser downloads. Untitled, their save dialog shows the
    // blob: URL in its title bar (Windows). The export call resolves once the
    // download starts, so only 'done' can say whether and where it was saved.
    session.defaultSession.on('will-download', (_event, item, webContents) => {
      item.setSaveDialogOptions({ title: 'Export' })
      item.once('done', (_doneEvent, state) => {
        if (webContents.isDestroyed()) return
        webContents.send('export:downloadDone', { state, filePath: item.getSavePath() })
      })
    })

    registerIpcHandlers()
    initBridgeRouter()
    installAppMenu()
    void migrateDraftsToLibrary()
    void watchLibrary()
    createEditorWindow()
    startMcpServer()
    initUpdater()

    // Windows/Linux: files arrive as launch arguments.
    if (process.platform !== 'darwin') {
      for (const filePath of collectOpenablePaths(cliArgs)) {
        requestOpenPath(filePath)
      }
    }

    app.on('activate', () => {
      if (!getEditorWindow()) createEditorWindow()
    })
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })

  app.on('will-quit', () => {
    shutdownAgents()
    stopMcpServer()
  })
}
