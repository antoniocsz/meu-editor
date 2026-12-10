'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useToast } from '@/components/toast'

/** Tempo para desfazer antes de a exclusão ir para a API. */
const UNDO_WINDOW_MS = 6000

interface PendingDelete {
  url: string
  timer: ReturnType<typeof setTimeout>
  onCommitted?: () => unknown
}

/** DELETE com keepalive: segue mesmo se a página for fechada no meio. */
async function sendDelete(url: string) {
  const response = await fetch(url, { method: 'DELETE', keepalive: true })
  if (!response.ok) {
    const text = await response.text().catch(() => '')
    let message = text
    try {
      message = (JSON.parse(text) as { error?: string }).error ?? text
    } catch {
      // texto puro
    }
    throw new Error(message || `erro ${response.status}`)
  }
}

/**
 * Remoção com "Desfazer": o item some da lista na hora (filtre com `isPending`), um aviso
 * oferece desfazer e o DELETE só sai depois do prazo. Sair da página envia o que estiver
 * pendente na mesma hora. Para itens leves (cena, variação, arquivo); exclusões em cascata
 * continuam com confirmação.
 */
export function useUndoableDelete() {
  const { toast } = useToast()
  const pending = useRef(new Map<string, PendingDelete>())
  const [pendingIds, setPendingIds] = useState<ReadonlySet<string>>(new Set())

  const sync = () => setPendingIds(new Set(pending.current.keys()))

  const commit = useCallback(
    async (id: string) => {
      const item = pending.current.get(id)
      if (!item) return
      try {
        await sendDelete(item.url)
        await item.onCommitted?.()
      } catch (err) {
        toast({
          tone: 'error',
          message: `Não foi possível remover: ${err instanceof Error ? err.message : String(err)}`
        })
      } finally {
        // Só sai de "pendente" depois de a lista recarregar: o item não pisca de volta.
        pending.current.delete(id)
        sync()
      }
    },
    [toast]
  )

  const remove = useCallback(
    (options: { id: string; url: string; message: string; onCommitted?: () => unknown }) => {
      const { id, url, message, onCommitted } = options
      if (pending.current.has(id)) return
      const timer = setTimeout(() => void commit(id), UNDO_WINDOW_MS)
      pending.current.set(id, { url, timer, ...(onCommitted ? { onCommitted } : {}) })
      sync()
      toast({
        message,
        duration: UNDO_WINDOW_MS,
        action: {
          label: 'Desfazer',
          onClick: () => {
            const item = pending.current.get(id)
            if (!item) return
            clearTimeout(item.timer)
            pending.current.delete(id)
            sync()
          }
        }
      })
    },
    [commit, toast]
  )

  // Fechar a janela ou trocar de tela não cancela a exclusão: envia o pendente agora.
  useEffect(() => {
    const map = pending.current
    const flush = () => {
      map.forEach((item) => {
        clearTimeout(item.timer)
        void sendDelete(item.url).catch(() => undefined)
      })
      map.clear()
    }
    window.addEventListener('pagehide', flush)
    return () => {
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [])

  const isPending = useCallback((id: string) => pendingIds.has(id), [pendingIds])

  return { remove, isPending }
}
