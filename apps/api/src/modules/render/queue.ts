import type { RenderJob } from '@saas/contracts'
import type { Db } from '../../storage'
import { executeRender, type RenderOptions } from './renderer'

export interface RenderQueueOptions {
  concurrency?: number
  timeoutMs?: number
  onError?: (error: unknown) => void
  execute?: (db: Db, job: RenderJob, options: RenderOptions) => Promise<void>
}

/**
 * Fila em memória com concorrência limitada. Os jobs são persistidos no banco;
 * ao reiniciar, `recoverInterruptedJobs` fecha os que ficaram abertos.
 */
export class RenderQueue {
  private readonly pending: RenderJob[] = []
  private readonly controllers = new Map<string, AbortController>()
  private readonly executions = new Set<Promise<void>>()
  private closed = false

  constructor(
    private readonly db: Db,
    private readonly options: RenderQueueOptions = {}
  ) {}

  get size(): number {
    return this.pending.length
  }

  get active(): number {
    return this.controllers.size
  }

  enqueue(job: RenderJob): void {
    if (this.closed) return
    this.pending.push(job)
    this.drain()
  }

  /** Aborta o que está rodando e descarta o que está na fila. */
  async shutdown(): Promise<void> {
    this.closed = true
    this.pending.length = 0
    for (const controller of this.controllers.values()) controller.abort()
    await Promise.allSettled([...this.executions])
  }

  private drain(): void {
    const concurrency = Math.max(1, this.options.concurrency ?? 1)
    while (!this.closed && this.controllers.size < concurrency && this.pending.length > 0) {
      const job = this.pending.shift()
      if (!job) return
      const controller = new AbortController()
      this.controllers.set(job.id, controller)
      const run = this.options.execute ?? executeRender
      const renderOptions: RenderOptions = { signal: controller.signal }
      if (this.options.timeoutMs !== undefined) renderOptions.timeoutMs = this.options.timeoutMs
      const execution = run(this.db, job, renderOptions)
        .catch((error) => this.options.onError?.(error))
        .finally(() => {
          this.controllers.delete(job.id)
          this.executions.delete(execution)
          this.drain()
        })
      this.executions.add(execution)
    }
  }
}
