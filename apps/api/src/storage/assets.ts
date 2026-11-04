import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { assetsRoot, ensureDataDirs } from './db'

export function assetFilePath(fileName: string) {
  return path.join(assetsRoot(), fileName)
}

export function saveAssetBuffer(buffer: Buffer, originalName: string) {
  ensureDataDirs()
  const ext = path.extname(originalName).toLowerCase().slice(0, 10)
  const fileName = `${randomUUID()}${ext}`
  fs.writeFileSync(assetFilePath(fileName), buffer)
  return { fileName, size: buffer.length }
}

export function removeAssetFile(fileName: string) {
  try {
    fs.rmSync(assetFilePath(fileName), { force: true })
  } catch {
    // arquivo já removido ou inacessível
  }
}

export function createAssetStream(fileName: string) {
  return fs.createReadStream(assetFilePath(fileName))
}

export function assetExists(fileName: string) {
  return fs.existsSync(assetFilePath(fileName))
}
