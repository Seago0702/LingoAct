const { execFile } = require('node:child_process')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { promisify } = require('node:util')
const runFile = promisify(execFile)

const workerFlag = '--lingoact-screen-capture'
const timeoutMs = 10_000

async function captureSources({ desktopCapturer, screen }, displayId) {
  const display = displayId === undefined
    ? screen.getPrimaryDisplay()
    : screen.getAllDisplays().find(item => item.id === displayId)
  if (!display) throw new Error('The selected display is no longer available.')

  const sources = await desktopCapturer.getSources({
    types: displayId === undefined ? ['screen', 'window'] : ['screen'],
    thumbnailSize: {
      width: Math.max(1920, Math.round(display.size.width * display.scaleFactor)),
      height: Math.max(1080, Math.round(display.size.height * display.scaleFactor)),
    },
    fetchWindowIcons: displayId === undefined,
  })

  if (displayId !== undefined) {
    const displays = screen.getAllDisplays()
    const index = displays.findIndex(item => item.id === displayId)
    const indexedSource = sources.find(item => item.id.startsWith(`screen:${index}:`)) || sources[index]
    // Older capture implementations can omit display_id. A source with a
    // different explicit ID must never be mistaken for the requested monitor.
    const source = sources.find(item => item.display_id === String(displayId))
      || (index !== -1 && indexedSource && !indexedSource.display_id ? indexedSource : null)
    if (!source || source.thumbnail.isEmpty()) throw new Error('No image was received from the selected display.')
    return { ...serializeSource(source), displayBounds: display.bounds }
  }

  return sources.map(serializeSource)
}

function serializeSource(source) {
  const { width, height } = source.thumbnail.getSize()
  return {
    id: source.id,
    displayId: source.display_id || null,
    name: source.name,
    width,
    height,
    thumbnailDataUrl: source.thumbnail.toDataURL(),
    appIconDataUrl: source.appIcon?.toDataURL() || null,
  }
}

async function captureInWorker({ executable, appPath, displayId, timeout = timeoutMs }) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'lingoact-capture-'))
  try {
    const profile = path.join(directory, 'profile')
    await fs.mkdir(profile)
    const args = [
      ...(appPath ? [appPath] : []),
      workerFlag,
      directory,
      displayId === undefined ? 'list' : String(displayId),
      `--user-data-dir=${profile}`,
    ]
    // A native crash never reaches a JS catch in the process making the call.
    // Use a fresh Electron process so a driver failure cannot close the class.
    await runFile(executable, args, { windowsHide: true, timeout })
    const result = JSON.parse(await fs.readFile(path.join(directory, 'result.json'), 'utf8'))
    if (result.error) throw new Error(result.error)
    return result.capture
  } catch (error) {
    if (error.killed) throw new Error('Screen capture timed out.')
    if (error.signal || typeof error.code === 'number') {
      throw new Error(`The screen capture process exited (${error.signal || error.code}).`)
    }
    throw error
  } finally {
    await fs.rm(directory, { recursive: true, force: true, maxRetries: 2 }).catch(() => {})
  }
}

async function runCaptureWorker(electron, directory, selection) {
  const { app } = electron
  try {
    app.setPath('userData', path.join(directory, 'profile'))
    await app.whenReady()
    let result
    try {
      result = { capture: await captureSources(electron, selection === 'list' ? undefined : Number(selection)) }
    } catch (error) {
      result = { error: error instanceof Error ? error.message : String(error) }
    }
    // Electron's packaged Windows GUI executable may not have a stdout stream.
    await fs.writeFile(path.join(directory, 'result.json'), JSON.stringify(result))
    app.exit(0)
  } catch {
    app.exit(1)
  }
}

module.exports = { workerFlag, captureSources, captureInWorker, runCaptureWorker }
