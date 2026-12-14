'use client'

import type { CaptionPreset, CaptionStyle } from '@saas/contracts'
import { Check } from 'lucide-react'
import { FieldLabel } from '@/components/field-hint'
import { Segmented } from '@/components/segmented'
import { cn } from '@/lib/utils'

const PRESETS: { value: CaptionPreset; label: string }[] = [
  { value: 'box', label: 'Caixa' },
  { value: 'highlight', label: 'Destaque' },
  { value: 'word', label: 'Palavra' }
]

const PRESET_HINT: Record<CaptionPreset, string> = {
  box: 'Frase em branco sobre fundo escuro.',
  highlight: 'Frase inteira com a palavra falada colorida, estilo Reels.',
  word: 'Uma palavra por vez, grande, na cor do destaque.'
}

const COLORS = [
  { value: '#F5B23D', label: 'Âmbar' },
  { value: '#FACC15', label: 'Amarelo' },
  { value: '#4ADE80', label: 'Verde' },
  { value: '#22D3EE', label: 'Ciano' },
  { value: '#F472B6', label: 'Rosa' },
  { value: '#FFFFFF', label: 'Branco' }
]

/** Estilo das legendas do vídeo inteiro: vale para todas as legendas, no player e no render. */
export function CaptionStyleControl({
  value,
  onChange,
  disabled
}: {
  value: CaptionStyle
  onChange: (style: CaptionStyle) => void
  disabled?: boolean
}) {
  return (
    <div className="space-y-2">
      <div className="space-y-1.5">
        <FieldLabel>Estilo das legendas</FieldLabel>
        <Segmented
          label="Estilo das legendas"
          value={value.preset}
          options={PRESETS}
          onChange={(preset) => onChange({ ...value, preset })}
          {...(disabled ? { disabled } : {})}
        />
        <p className="text-xs text-muted-foreground">{PRESET_HINT[value.preset]} Vale para todas as legendas.</p>
      </div>
      {value.preset !== 'box' ? (
        <div className="space-y-1.5">
          <FieldLabel>Cor do destaque</FieldLabel>
          <div role="radiogroup" aria-label="Cor do destaque" className="flex flex-wrap gap-1.5">
            {COLORS.map((color) => {
              const checked = value.color.toUpperCase() === color.value
              return (
                <button
                  key={color.value}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  aria-label={color.label}
                  title={color.label}
                  disabled={disabled}
                  onClick={() => onChange({ ...value, color: color.value })}
                  className={cn(
                    'flex size-7 items-center justify-center rounded-full border outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring',
                    checked ? 'border-foreground ring-2 ring-foreground/30' : 'border-border'
                  )}
                  style={{ backgroundColor: color.value }}
                >
                  {checked ? <Check className="size-4 text-black" aria-hidden="true" /> : null}
                </button>
              )
            })}
          </div>
        </div>
      ) : null}
    </div>
  )
}
