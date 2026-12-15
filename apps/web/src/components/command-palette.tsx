'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Dialog } from '@base-ui/react/dialog'
import { Bot, Clapperboard, CornerDownLeft, FileText, LibraryBig, Plus, Search, Settings, UserRound, type LucideIcon } from 'lucide-react'
import type { Content } from '@saas/contracts'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'

type PaletteItem = {
  id: string
  label: string
  hint?: string
  icon: LucideIcon
  group: 'Ações' | 'Edições'
  run: () => void
}

/** Minúsculas e sem acento: "edição" acha "Edicao". */
function normalize(text: string) {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

/** ⌘ no Mac, Ctrl no resto — só para mostrar; o atalho aceita os dois. */
export function modKey() {
  return typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'
}

const SHORTCUTS: [string, string][] = [
  ['K', 'Busca rápida'],
  ['N', 'Nova edição'],
  ['S', 'Salvar (thumbnail e vídeo)']
]

export function CommandPalette({
  open,
  onOpenChange,
  onNewEdition
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onNewEdition: () => void
}) {
  const router = useRouter()
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [contents, setContents] = useState<Content[] | null>(null)
  const mod = modKey()

  // Busca as edições a cada abertura: a lista muda enquanto o app está aberto.
  useEffect(() => {
    if (!open) return
    setQuery('')
    setActive(0)
    let cancelled = false
    api
      .get<Content[]>('/api/contents')
      .then((items) => {
        if (!cancelled) setContents(items)
      })
      .catch(() => {
        if (!cancelled) setContents([])
      })
    return () => {
      cancelled = true
    }
  }, [open])

  const items = useMemo<PaletteItem[]>(() => {
    const go = (href: string) => () => router.push(href)
    const actions: PaletteItem[] = [
      { id: 'new', label: 'Nova edição', hint: `${mod}+N`, icon: Plus, group: 'Ações', run: onNewEdition },
      { id: 'home', label: 'Ir para Edições', icon: Clapperboard, group: 'Ações', run: go('/') },
      { id: 'assets', label: 'Ir para Biblioteca', icon: LibraryBig, group: 'Ações', run: go('/assets') },
      { id: 'avatars', label: 'Ir para Avatares', icon: UserRound, group: 'Ações', run: go('/avatares') },
      { id: 'agents', label: 'Ir para Assistentes', icon: Bot, group: 'Ações', run: go('/agentes') },
      {
        id: 'settings',
        label: 'Ir para Configurações',
        icon: Settings,
        group: 'Ações',
        run: go('/configuracoes')
      }
    ]
    const editions: PaletteItem[] = [...(contents ?? [])]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((content) => ({
        id: content.id,
        label: content.title,
        hint: new Date(content.updatedAt).toLocaleDateString('pt-BR'),
        icon: FileText,
        group: 'Edições' as const,
        run: go(`/contents/${content.id}`)
      }))

    const term = normalize(query.trim())
    if (!term) return [...editions.slice(0, 6), ...actions]
    const match = (item: PaletteItem) => normalize(item.label).includes(term)
    return [...editions.filter(match).slice(0, 12), ...actions.filter(match)]
  }, [contents, query, router, onNewEdition, mod])

  const safeActive = Math.min(active, Math.max(items.length - 1, 0))

  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-index="${safeActive}"]`)
      ?.scrollIntoView({ block: 'nearest' })
  }, [safeActive])

  const choose = (item: PaletteItem | undefined) => {
    if (!item) return
    onOpenChange(false)
    item.run()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (items.length === 0) return
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActive((safeActive + step + items.length) % items.length)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      choose(items[safeActive])
    }
  }

  const activeId = items[safeActive] ? `palette-${items[safeActive].id}` : undefined

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/50 transition-opacity data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup
          initialFocus={inputRef}
          className="fixed top-[12vh] left-1/2 z-50 flex max-h-[70vh] w-[min(36rem,calc(100vw-2rem))] -translate-x-1/2 flex-col overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-2xl outline-none transition-[opacity,transform] data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0"
        >
          <Dialog.Title className="sr-only">Busca rápida</Dialog.Title>
          <div className="flex items-center gap-2 border-b px-3">
            <Search className="size-4 shrink-0 text-subtle-foreground" aria-hidden="true" />
            <input
              ref={inputRef}
              role="combobox"
              aria-expanded="true"
              aria-controls="palette-list"
              aria-activedescendant={activeId}
              aria-autocomplete="list"
              aria-label="Buscar edições e ações"
              placeholder="Buscar edições e ações…"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setActive(0)
              }}
              onKeyDown={onKeyDown}
              className="h-12 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-subtle-foreground"
            />
            <kbd className="rounded border bg-secondary px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
              Esc
            </kbd>
          </div>

          <ul
            ref={listRef}
            id="palette-list"
            role="listbox"
            aria-label="Resultados"
            className="min-h-0 flex-1 overflow-y-auto p-2"
          >
            {contents === null ? (
              <li className="px-3 py-6 text-center text-sm text-muted-foreground">Carregando…</li>
            ) : items.length === 0 ? (
              <li className="px-3 py-6 text-center text-sm text-muted-foreground">
                Nada encontrado para “{query.trim()}”.
              </li>
            ) : (
              items.map((item, index) => {
                const firstOfGroup = index === 0 || items[index - 1]?.group !== item.group
                return (
                  <li key={item.id} role="presentation">
                    {firstOfGroup ? (
                      <p className="px-2 pt-2 pb-1 text-xs font-medium text-subtle-foreground" aria-hidden="true">
                        {item.group === 'Edições' && !query.trim() ? 'Edições recentes' : item.group}
                      </p>
                    ) : null}
                    <div
                      id={`palette-${item.id}`}
                      role="option"
                      aria-selected={index === safeActive}
                      data-index={index}
                      onMouseMove={() => setActive(index)}
                      onClick={() => choose(item)}
                      className={cn(
                        'flex min-h-10 cursor-pointer items-center gap-2.5 rounded-md px-2 text-sm',
                        index === safeActive ? 'bg-accent text-accent-foreground' : 'text-foreground'
                      )}
                    >
                      <item.icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate">{item.label}</span>
                      {item.hint ? (
                        <span className="shrink-0 text-xs text-subtle-foreground">{item.hint}</span>
                      ) : null}
                      {index === safeActive ? (
                        <CornerDownLeft className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                      ) : null}
                    </div>
                  </li>
                )
              })
            )}
          </ul>

          <div className="flex flex-wrap gap-x-4 gap-y-1 border-t px-3 py-2 text-xs text-muted-foreground">
            {SHORTCUTS.map(([key, label]) => (
              <span key={key} className="flex items-center gap-1.5">
                <kbd className="rounded border bg-secondary px-1.5 py-0.5 font-mono text-[11px]">
                  {mod}+{key}
                </kbd>
                {label}
              </span>
            ))}
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
