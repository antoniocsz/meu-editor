import type { AvatarStyle, MouthShape } from '@saas/contracts'

/** Tamanho das imagens dos estilos DiceBear (quadradas, fundo transparente). */
export const DICEBEAR_SIZE = 512

type Collection = typeof import('@dicebear/collection')
type Core = typeof import('@dicebear/core')

let loading: Promise<{ core: Core; collection: Collection }> | null = null

/** Carrega o DiceBear só quando o gerador abre (não pesa nas outras páginas). */
export function loadDicebear() {
  loading ??= Promise.all([import('@dicebear/core'), import('@dicebear/collection')]).then(([core, collection]) => ({
    core,
    collection
  }))
  return loading
}

/** SVG do avatar do estilo, com a semente e a boca do formato pedido. */
export function dicebearSvg(
  lib: { core: Core; collection: Collection },
  style: AvatarStyle,
  seed: string,
  shape: MouthShape
): string {
  const definition = lib.collection[style.id as keyof Collection]
  return lib.core
    .createAvatar(definition as Parameters<Core['createAvatar']>[0], {
      seed,
      size: DICEBEAR_SIZE,
      ...(style.options ?? {}),
      [style.mouthOption]: [style.mouths[shape]]
    })
    .toString()
}

export const randomSeeds = (count: number) =>
  Array.from({ length: count }, () => Math.random().toString(36).slice(2, 10))
