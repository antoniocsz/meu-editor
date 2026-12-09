import fs from 'node:fs'
import path from 'node:path'
import type { BrowserWindow, Rectangle } from 'electron'

export interface WindowState {
  bounds: Partial<Rectangle>
  maximized: boolean
}

const DEFAULT_STATE: WindowState = { bounds: { width: 1440, height: 900 }, maximized: false }

export function loadWindowState(file: string): WindowState {
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as WindowState
    return parsed.bounds ? parsed : DEFAULT_STATE
  } catch {
    return DEFAULT_STATE
  }
}

export function trackWindowState(win: BrowserWindow, file: string) {
  const save = () => {
    if (win.isDestroyed()) return
    const state: WindowState = { bounds: win.getNormalBounds(), maximized: win.isMaximized() }
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, JSON.stringify(state))
  }
  win.on('close', save)
}
