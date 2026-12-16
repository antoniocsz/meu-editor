import type { MouthShape } from './lipsync'
import type { AssetCredit } from './openverse'

/**
 * Estilos do DiceBear (biblioteca MIT; cada estilo tem a licença do seu autor) que têm bocas
 * suficientes para falar. `mouths` liga cada formato do Rhubarb a uma boca do estilo, escolhida
 * olhando as variações: mesma posição no rosto, da fechada à bem aberta.
 */
export interface AvatarStyle {
  /** Nome do export em `@dicebear/collection`. */
  id: string
  title: string
  creator: string
  /** Código para `licenseLabel`: `by`, `cc0` ou `free` (uso livre, sem licença CC). */
  license: 'by' | 'cc0' | 'free'
  licenseVersion: string | null
  licenseUrl: string
  /** Página do estilo no DiceBear. */
  homepage: string
  /** Opção do estilo que troca a boca (`mouth`; no Notionists, `lips`). */
  mouthOption: 'mouth' | 'lips'
  mouths: Record<MouthShape, string>
  /** Opções fixas: tira o que cobre a boca (barba, mão no rosto, chupeta). */
  options?: Record<string, unknown>
}

const CC_BY = 'https://creativecommons.org/licenses/by/4.0/'
const CC0 = 'https://creativecommons.org/publicdomain/zero/1.0/'

export const AVATAR_STYLES: readonly AvatarStyle[] = [
  {
    id: 'lorelei',
    title: 'Lorelei',
    creator: 'Lisa Wischofsky',
    license: 'cc0',
    licenseVersion: '1.0',
    licenseUrl: CC0,
    homepage: 'https://www.dicebear.com/styles/lorelei/',
    mouthOption: 'mouth',
    mouths: {
      X: 'happy01',
      A: 'happy02',
      B: 'happy06',
      C: 'happy05',
      D: 'sad01',
      E: 'sad02',
      F: 'happy11',
      G: 'happy16',
      H: 'happy07'
    }
  },
  {
    id: 'adventurer',
    title: 'Adventurer',
    creator: 'Lisa Wischofsky',
    license: 'by',
    licenseVersion: '4.0',
    licenseUrl: CC_BY,
    homepage: 'https://www.dicebear.com/styles/adventurer/',
    mouthOption: 'mouth',
    mouths: {
      X: 'variant02',
      A: 'variant09',
      B: 'variant22',
      C: 'variant25',
      D: 'variant15',
      E: 'variant03',
      F: 'variant20',
      G: 'variant11',
      H: 'variant26'
    }
  },
  {
    id: 'notionists',
    title: 'Notionists',
    creator: 'Zoish',
    license: 'cc0',
    licenseVersion: '1.0',
    licenseUrl: CC0,
    homepage: 'https://www.dicebear.com/styles/notionists/',
    mouthOption: 'lips',
    mouths: {
      X: 'variant17',
      A: 'variant13',
      B: 'variant05',
      C: 'variant27',
      D: 'variant25',
      E: 'variant29',
      F: 'variant15',
      G: 'variant26',
      H: 'variant11'
    },
    options: { beardProbability: 0, gestureProbability: 0 }
  },
  {
    id: 'micah',
    title: 'Micah',
    creator: 'Micah Lanier',
    license: 'by',
    licenseVersion: '4.0',
    licenseUrl: CC_BY,
    homepage: 'https://www.dicebear.com/styles/micah/',
    mouthOption: 'mouth',
    mouths: {
      X: 'smile',
      A: 'smirk',
      B: 'nervous',
      C: 'laughing',
      D: 'surprised',
      E: 'surprised',
      F: 'pucker',
      G: 'nervous',
      H: 'laughing'
    },
    options: { facialHairProbability: 0 }
  },
  {
    id: 'avataaars',
    title: 'Avataaars',
    creator: 'Pablo Stanley',
    license: 'free',
    licenseVersion: null,
    licenseUrl: 'https://avataaars.com/',
    homepage: 'https://www.dicebear.com/styles/avataaars/',
    mouthOption: 'mouth',
    mouths: {
      X: 'twinkle',
      A: 'serious',
      B: 'default',
      C: 'smile',
      D: 'screamOpen',
      E: 'disbelief',
      F: 'default',
      G: 'grimace',
      H: 'concerned'
    },
    options: { facialHairProbability: 0 }
  },
  {
    id: 'toonHead',
    title: 'Toon Head',
    creator: 'Johan Melin',
    license: 'by',
    licenseVersion: '4.0',
    licenseUrl: CC_BY,
    homepage: 'https://www.dicebear.com/styles/toon-head/',
    mouthOption: 'mouth',
    mouths: { X: 'smile', A: 'smile', B: 'angry', C: 'laugh', D: 'agape', E: 'agape', F: 'agape', G: 'angry', H: 'laugh' },
    options: { beardProbability: 0 }
  },
  {
    id: 'personas',
    title: 'Personas',
    creator: 'Draftbit',
    license: 'by',
    licenseVersion: '4.0',
    licenseUrl: CC_BY,
    homepage: 'https://www.dicebear.com/styles/personas/',
    mouthOption: 'mouth',
    mouths: {
      X: 'smile',
      A: 'smirk',
      B: 'bigSmile',
      C: 'bigSmile',
      D: 'surprise',
      E: 'surprise',
      F: 'lips',
      G: 'bigSmile',
      H: 'surprise'
    },
    options: { facialHairProbability: 0 }
  }
]

export const avatarStyle = (id: string) => AVATAR_STYLES.find((style) => style.id === id) ?? null

/** Crédito do estilo, guardado nas imagens das bocas (vai para "Copiar crédito" e o pacote). */
export function avatarStyleCredit(style: AvatarStyle): AssetCredit {
  const license =
    style.license === 'cc0' ? 'CC0' : style.license === 'free' ? 'uso livre' : `CC BY ${style.licenseVersion ?? ''}`.trim()
  return {
    source: 'dicebear',
    sourceId: style.id,
    title: `${style.title} (DiceBear)`,
    creator: style.creator,
    creatorUrl: null,
    license: style.license,
    licenseVersion: style.licenseVersion,
    licenseUrl: style.licenseUrl,
    landingUrl: style.homepage,
    attribution: `Avatar: "${style.title}" por ${style.creator}, ${license}, via DiceBear (${style.homepage})`,
    provider: 'DiceBear'
  }
}
