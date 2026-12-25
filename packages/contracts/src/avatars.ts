import { Type, type Static } from '@sinclair/typebox'
import type { MouthShape } from './lipsync'
import { AvatarVoiceSchema, type AvatarVoice } from './speech'

/** Uma gravação da voz do criador, guardada como áudio WAV na Biblioteca. */
export interface VoiceSample {
  assetId: string
  name: string
  durationSeconds: number | null
  /** Texto lido na gravação (dos textos de leitura); vai junto na clonagem e deixa o clone mais fiel. */
  transcript: string | null
  createdAt: string
}

/** Personagem reutilizável nos vídeos: nome, imagem e a voz do criador. */
export interface Avatar {
  id: string
  name: string
  /** Imagem da Biblioteca que representa o avatar; `null` até escolher uma. */
  imageAssetId: string | null
  /** Amostras da voz, da mais antiga para a mais nova. */
  voiceSamples: VoiceSample[]
  /** Soma da duração das amostras, em segundos. */
  voiceSeconds: number
  /**
   * Voz clonada no serviço (ElevenLabs). `upToDate` é falso quando as amostras mudaram depois
   * da clonagem: a próxima fala gerada clona de novo.
   */
  voiceClone: { provider: 'elevenlabs'; createdAt: string; upToDate: boolean } | null
  /** ServiÃ§o, modelo e voz das falas geradas. */
  voice: AvatarVoice
  /** Imagem (asset) de cada formato de boca; o avatar fala no vídeo quando tem as de A a F. */
  mouths: Partial<Record<MouthShape, string>>
  /**
   * Imagem do avatar de olhos fechados (boca em repouso, mesmo enquadramento das bocas). Com ela,
   * o avatar pisca de tempos em tempos no vídeo; `null` deixa os olhos sempre abertos.
   */
  blinkAssetId: string | null
  createdAt: string
  updatedAt: string
}

export const AvatarCreateSchema = Type.Object(
  { name: Type.String({ minLength: 1, maxLength: 80 }) },
  { additionalProperties: false }
)
export type AvatarCreate = Static<typeof AvatarCreateSchema>

const MouthImage = Type.Optional(Type.Union([Type.String({ minLength: 1 }), Type.Null()]))

export const AvatarPatchSchema = Type.Object(
  {
    name: Type.Optional(Type.String({ minLength: 1, maxLength: 80 })),
    imageAssetId: Type.Optional(Type.Union([Type.String({ minLength: 1 }), Type.Null()])),
    /** Imagem de olhos fechados para piscar; `null` tira. */
    blinkAssetId: Type.Optional(Type.Union([Type.String({ minLength: 1 }), Type.Null()])),
    /** Troca as bocas informadas; `null` tira a imagem daquele formato. */
    mouths: Type.Optional(
      Type.Object(
        {
          X: MouthImage,
          A: MouthImage,
          B: MouthImage,
          C: MouthImage,
          D: MouthImage,
          E: MouthImage,
          F: MouthImage,
          G: MouthImage,
          H: MouthImage
        },
        { additionalProperties: false, minProperties: 1 }
      )
    ),
    voice: Type.Optional(AvatarVoiceSchema)
  },
  { additionalProperties: false, minProperties: 1 }
)
export type AvatarPatch = Static<typeof AvatarPatchSchema>

/**
 * Limites de cada gravação. O total recomendado é o que os serviços de clonagem de voz pedem
 * para um resultado bom (1 minuto de fala limpa, em uma ou várias gravações).
 */
export const VOICE_SAMPLE_LIMITS = {
  minSeconds: 3,
  maxSeconds: 300,
  recommendedTotalSeconds: 60,
  /** Volume médio abaixo disto é tratado como gravação sem som (microfone mudo ou errado). */
  silentMeanDb: -50
} as const

/** Texto de leitura mais longo que isto não é aceito como transcrição da gravação. */
export const VOICE_TRANSCRIPT_MAX = 2000

/**
 * Textos para ler em voz alta (o primeiro é uma conversa: o clone copia o jeito de falar): frases variadas (perguntas, números, nomes, emoção) cobrem os
 * sons do português e deixam a voz clonada mais natural.
 */
export const VOICE_READING_TEXTS: readonly string[] = [
  'E aí, tudo certo? Olha, eu vou ser sincero com você: eu demorei muito pra entender isso. Eu ' +
    'achava que organizar o dinheiro era coisa de gente chata, cheia de planilha… até o dia em que eu ' +
    'olhei o extrato e pensei: "cara, pra onde foi tudo isso?" Foi aí que eu comecei a fazer uma ' +
    'coisa bem simples. E sabe o que aconteceu? Em três meses, sobrou dinheiro. Sério! Então fica ' +
    'comigo, que hoje eu te mostro como.',
  'Oi, tudo bem? Hoje eu vou te mostrar um jeito simples de organizar a semana. Primeiro, anote ' +
    'tudo o que precisa ser feito. Depois, escolha as três coisas mais importantes e comece por ' +
    'elas. Parece pouco, mas faz uma diferença enorme no fim do mês.',
  'Você sabia que dá para economizar quase trezentos reais por mês só revendo assinaturas? Eu ' +
    'também não acreditava, até colocar tudo numa planilha. Streaming, aplicativo, academia que ' +
    'eu nem frequentava... Foi um susto, mas valeu a pena!',
  'Quando comecei, eu errava bastante. Gravava o vídeo inteiro, achava que estava ótimo e, no dia ' +
    'seguinte, percebia que o áudio tinha ficado baixo. Por isso eu sempre repito: teste antes, ' +
    'ajuste a luz, confira o som e só então aperte o botão de gravar.',
  'Agora presta atenção nessa dica, porque ela muda o jogo. Se a ideia não cabe em uma frase, ela ' +
    'ainda não está pronta. Escreva, corte o que sobra e leia em voz alta. Ficou claro? Então ' +
    'grava. Ficou confuso? Volta e simplifica.'
]
