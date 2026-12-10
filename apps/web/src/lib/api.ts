import { ApiError, createApiClient } from '@saas/api-client'

export const api = createApiClient({ baseUrl: '' })

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/**
 * Mensagem de erro que diz o que fazer. Falhas conhecidas (sem conexão, tempo esgotado, chave
 * recusada, limite de uso, item sumido, erro interno) viram orientação; o resto passa como
 * veio do servidor, com inicial maiúscula.
 */
export function errorMessage(err: unknown) {
  const raw = err instanceof Error ? err.message : String(err)
  const status = err instanceof ApiError ? err.status : null
  const lower = raw.toLowerCase()

  if (status === 0) {
    return lower.includes('tempo esgotado')
      ? 'A resposta demorou demais. Tente de novo; se repetir, o serviço pode estar ocupado.'
      : 'Não foi possível falar com o serviço local. Se o app acabou de abrir, espere alguns segundos e tente de novo.'
  }
  if (
    status === 401 ||
    status === 403 ||
    /api key|apikey|unauthorized|invalid.*key|incorrect.*key|chave/.test(lower)
  ) {
    return 'O serviço recusou a chave de API. Confira a chave em Configurações.'
  }
  if (status === 429 || /rate limit|quota|insufficient/.test(lower)) {
    return 'O serviço atingiu o limite de uso ou de créditos. Espere um pouco ou confira o saldo da conta.'
  }
  if (status === 404) {
    return 'Este item não existe mais — pode ter sido removido. Recarregue a página.'
  }
  if (status !== null && status >= 500 && /^(erro interno|internal server error)\.?$/i.test(raw.trim())) {
    return 'Algo deu errado no serviço local. Tente de novo; se continuar, abra os logs (Arquivo › Abrir pasta de logs).'
  }
  return capitalize(raw)
}
