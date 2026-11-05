'use client'

import { useEffect, useRef, useState } from 'react'
import { PaperclipIcon, XIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/**
 * Input de arquivo com gatilho estilizado. O input nativo fica escondido e
 * mantém `name`/`File` no `FormData`; o nome escolhido aparece ao lado e pode
 * ser limpo (inclusive quando o formulário é resetado).
 */
export function FileInput({
  id,
  name,
  accept,
  disabled,
  className
}: {
  id: string
  name: string
  accept?: string
  disabled?: boolean
  className?: string
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const statusId = `${id}-status`

  useEffect(() => {
    const form = inputRef.current?.form
    if (!form) return
    const onReset = () => setFile(null)
    form.addEventListener('reset', onReset)
    return () => form.removeEventListener('reset', onReset)
  }, [])

  const clear = () => {
    if (inputRef.current) inputRef.current.value = ''
    setFile(null)
  }

  return (
    <div className={cn('flex min-w-0 flex-wrap items-center gap-2', className)}>
      <input
        ref={inputRef}
        id={id}
        name={name}
        type="file"
        accept={accept}
        disabled={disabled}
        tabIndex={-1}
        aria-describedby={statusId}
        className="sr-only"
        onChange={(event) => setFile(event.currentTarget.files?.[0] ?? null)}
      />
      <Button
        type="button"
        variant="outline"
        disabled={disabled}
        aria-describedby={statusId}
        onClick={() => inputRef.current?.click()}
      >
        <PaperclipIcon aria-hidden="true" />
        {file ? 'Trocar arquivo' : 'Escolher arquivo'}
      </Button>
      <span
        id={statusId}
        aria-live="polite"
        className="min-w-0 flex-1 truncate text-sm text-muted-foreground"
      >
        {file ? file.name : 'Nenhum arquivo escolhido'}
      </span>
      {file ? (
        <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={clear}>
          <XIcon aria-hidden="true" />
          Limpar
        </Button>
      ) : null}
    </div>
  )
}
