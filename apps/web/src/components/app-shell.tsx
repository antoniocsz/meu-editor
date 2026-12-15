'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { Bot, Clapperboard, LibraryBig, Menu, Search, Settings, UserRound, X } from 'lucide-react'
import { CommandPalette, modKey } from '@/components/command-palette'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const NAV_ITEMS = [
  { href: '/', label: 'Edições', icon: Clapperboard },
  { href: '/assets', label: 'Biblioteca', icon: LibraryBig },
  { href: '/avatares', label: 'Avatares', icon: UserRound },
  { href: '/agentes', label: 'Assistentes', icon: Bot },
  { href: '/configuracoes', label: 'Configurações', icon: Settings }
] as const

function isActive(pathname: string, href: string) {
  return href === '/' ? pathname === '/' : pathname.startsWith(href)
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const current = pathname.replace(/\/+$/, '') || '/'
  const [open, setOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [mod, setMod] = useState('Ctrl')
  const router = useRouter()

  useEffect(() => {
    setOpen(false)
  }, [current])

  useEffect(() => setMod(modKey()), [])

  /** Ctrl+N: em Edições foca o campo; de outra tela, vai para lá e o campo recebe o foco. */
  const newEdition = useCallback(() => {
    const field = document.getElementById('edition-title')
    if (current === '/' && field) {
      field.scrollIntoView({ block: 'center' })
      field.focus()
    } else {
      router.push('/?nova=1')
    }
  }, [current, router])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey) return
      const key = event.key.toLowerCase()
      if (key === 'k') {
        event.preventDefault()
        setPaletteOpen((value) => !value)
      } else if (key === 'n') {
        event.preventDefault()
        setPaletteOpen(false)
        newEdition()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [newEdition])

  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
      >
        Pular para o conteúdo
      </a>

      <aside className="sticky top-0 z-40 border-b border-border/80 bg-background/95 backdrop-blur-sm lg:h-dvh lg:w-64 lg:shrink-0 lg:overflow-y-auto lg:border-b-0 lg:border-r lg:bg-sidebar">
        <div className="flex h-14 items-center gap-2 px-4 lg:h-16">
          <Link
            href="/"
            className="flex min-w-0 items-center gap-2.5 rounded-md text-sm font-semibold tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="grid size-7 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground">
              <Clapperboard className="size-4" aria-hidden="true" />
            </span>
            <span className="truncate">Meu Editor</span>
          </Link>

          <Button
            variant="ghost"
            size="icon-lg"
            className="ml-auto size-11 text-muted-foreground lg:hidden"
            aria-expanded={open}
            aria-controls="nav-principal"
            aria-label={open ? 'Fechar navegação' : 'Abrir navegação'}
            onClick={() => setOpen((value) => !value)}
          >
            {open ? (
              <X className="size-5" aria-hidden="true" />
            ) : (
              <Menu className="size-5" aria-hidden="true" />
            )}
          </Button>
        </div>

        <nav
          id="nav-principal"
          aria-label="Principal"
          className={cn(
            'border-t border-border/80 px-3 py-2 lg:mt-2 lg:border-t-0 lg:py-0',
            open ? 'block' : 'hidden lg:block'
          )}
        >
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="mb-2 flex min-h-11 w-full items-center gap-2.5 rounded-md border border-border/80 bg-background/60 px-3 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:min-h-9"
            aria-keyshortcuts="Control+K Meta+K"
          >
            <Search className="size-4 shrink-0" aria-hidden="true" />
            <span className="flex-1 text-left">Buscar</span>
            <kbd className="rounded border bg-secondary px-1.5 py-0.5 font-mono text-[11px]">
              {mod}+K
            </kbd>
          </button>
          <ul className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const active = isActive(current, item.href)
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex min-h-11 items-center gap-2.5 rounded-md px-3 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:min-h-9',
                      active && 'bg-accent font-medium text-accent-foreground'
                    )}
                  >
                    <item.icon className="size-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <div id="conteudo" className="flex-1">
          {children}
        </div>
      </div>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} onNewEdition={newEdition} />
    </div>
  )
}
