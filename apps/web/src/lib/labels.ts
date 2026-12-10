import type { AgentModel } from '@saas/contracts'

/** Nome do modelo para o usuário; o id técnico fica só em detalhes. */
export const MODEL_LABEL: Record<AgentModel, string> = {
  'glm-5.3-flash': 'Rápido (texto)',
  'mimo-v2.6-flash': 'Multimodal (entende imagens)'
}

export function modelLabel(model: string) {
  return MODEL_LABEL[model as AgentModel] ?? model
}

/** Primeira linha não vazia de um erro longo: o resumo que cabe ao lado do status. */
export function firstLine(text: string | null | undefined) {
  return text?.split(/\r?\n/).find((line) => line.trim())?.trim() ?? ''
}

/** Nome de cada assistente (a API devolve o id também como nome). */
const SKILL_LABEL: Record<string, string> = {
  'art-director': 'Diretor de arte',
  'script-doctor': 'Revisor de roteiro',
  scriptwriter: 'Roteirista',
  'social-strategist': 'Estrategista de redes',
  storyboard: 'Storyboard (cenas)'
}

export function skillLabel(id: string) {
  return SKILL_LABEL[id] ?? id
}
