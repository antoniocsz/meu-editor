export type AgentModel = 'glm-5.3-flash' | 'mimo-v2.6-flash'

export const AGENT_MODELS: Record<AgentModel, string> = {
  'glm-5.3-flash': 'opencode-go/glm-5.3-flash',
  'mimo-v2.6-flash': 'opencode-go/mimo-v2.6-flash'
}

export type AgentSkillCategory = 'content' | 'dev'

export interface AgentSkill {
  id: string
  name: string
  description: string
  category: AgentSkillCategory
}

export interface AgentRun {
  id: string
  contentId: string | null
  skill: string
  model: AgentModel
  prompt: string
  output: string
  status: 'done' | 'error'
  error: string | null
  createdAt: string
}

export interface AgentRunInput {
  contentId?: string | null
  skill: string
  prompt: string
  model?: AgentModel
}
