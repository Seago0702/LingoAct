import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { captureInWorker, captureSources } from '../electron/screenCapture.cjs'

test('capture serializes only the selected monitor at the requested display scale', async () => {
  const first = { id: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 } }
  const second = { id: 2, bounds: { x: -2560, y: 0, width: 2560, height: 1440 }, size: { width: 2560, height: 1440 }, scaleFactor: 1.5 }
  const thumbnail = {
    isEmpty: () => false,
    getSize: () => ({ width: 3840, height: 2160 }),
    toDataURL: () => 'data:image/png;base64,test',
  }
  const result = await captureSources({
    screen: { getAllDisplays: () => [first, second] },
    desktopCapturer: { getSources: async (options) => {
      assert.deepEqual(options, {
        types: ['screen'], thumbnailSize: { width: 3840, height: 2160 }, fetchWindowIcons: false,
      })
      return [
        { display_id: '2', id: 'screen:0:0', name: 'Second', thumbnail },
        { display_id: '1', id: 'screen:1:0', thumbnail: { toDataURL: () => assert.fail('Encoded the wrong display') } },
      ]
    } },
  }, 2)
  assert.deepEqual(result.displayBounds, second.bounds)
  assert.equal(result.width, 3840)
  assert.equal(result.displayId, '2')
})

test('an isolated capture process can return a screenshot, exit unexpectedly or time out', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'lingoact-capture-test-'))
  const appPath = path.join(directory, 'worker.cjs')
  try {
    await writeFile(appPath, `
      const { writeFileSync } = require('node:fs')
      const { join } = require('node:path')
      const [flag, directory, display] = process.argv.slice(2)
      if (flag !== '--lingoact-screen-capture') process.exit(2)
      if (display === '2') process.exit(7)
      if (display === '3') setInterval(() => {}, 1000)
      else writeFileSync(join(directory, 'result.json'), JSON.stringify({ capture: { display } }))
    `)
    const executable = process.execPath
    assert.deepEqual(await captureInWorker({ executable, appPath, displayId: 1 }), { display: '1' })
    await assert.rejects(captureInWorker({ executable, appPath, displayId: 2 }), /capture process exited \(7\)/)
    await assert.rejects(captureInWorker({ executable, appPath, displayId: 3, timeout: 250 }), /capture timed out/)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
