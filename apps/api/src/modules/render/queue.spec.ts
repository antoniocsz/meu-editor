import { describe, expect, it } from 'vitest'
import type { RenderJob } from '@saas/contracts'
import { openDb } from '../../storage'
import { RenderQueue } from './queue'

const job = (id: string): RenderJob => ({
  id,
  contentId: 'content',
  format: '9:16',
  status: 'queued',
  outputPath: null,
  error: null,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString()
})

const tick = () => new Promise((resolve) => setImmediate(resolve))

describe('RenderQueue', () => {
  it('respeita a concorrência e mantém a ordem da fila', async () => {
    const started: string[] = []
    const resolvers: Array<() => void> = []
    let active = 0
    let peak = 0

    const queue = new RenderQueue(openDb(':memory:'), {
      concurrency: 1,
      execute: async (_db, current) => {
        started.push(current.id)
        active++
        peak = Math.max(peak, active)
        await new Promise<void>((resolve) => resolvers.push(resolve))
        active--
      }
    })

    queue.enqueue(job('a'))
    queue.enqueue(job('b'))
    queue.enqueue(job('c'))
    await tick()
    expect(started).toEqual(['a'])
    expect(queue.size).toBe(2)

    resolvers.shift()?.()
    await tick()
    expect(started).toEqual(['a', 'b'])

    resolvers.shift()?.()
    await tick()
    resolvers.shift()?.()
    await tick()

    expect(started).toEqual(['a', 'b', 'c'])
    expect(peak).toBe(1)
    expect(queue.active).toBe(0)
  })

  it('aborta o job em execução e descarta a fila no shutdown', async () => {
    let aborted = false
    const queue = new RenderQueue(openDb(':memory:'), {
      concurrency: 1,
      execute: async (_db, _current, options) => {
        await new Promise<void>((resolve) => {
          options.signal?.addEventListener('abort', () => {
            aborted = true
            resolve()
          })
        })
      }
    })

    queue.enqueue(job('a'))
    queue.enqueue(job('b'))
    await tick()
    expect(queue.active).toBe(1)
    expect(queue.size).toBe(1)

    await queue.shutdown()
    expect(aborted).toBe(true)
    expect(queue.active).toBe(0)
    expect(queue.size).toBe(0)
  })
})
