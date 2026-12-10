import path from 'node:path'
import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  transpilePackages: ['@saas/contracts', '@saas/api-client'],
  allowedDevOrigins: ['127.0.0.1'],
  agentRules: false,
  // O indicador do Next aparecia por cima da sidebar no app desktop.
  devIndicators: false,
  // Servidor autocontido para o instalador do app desktop (apps/desktop/scripts/stage.mjs).
  output: 'standalone',
  outputFileTracingRoot: path.join(import.meta.dirname, '..', '..'),
  // App local: gzip não ganha nada e atrapalharia o Range dos vídeos que passam pelo proxy /api.
  compress: false
  // `/api/*` vai para a API por `src/app/api/[...path]/route.ts`, que lê API_URL em tempo de
  // execução (um rewrite aqui gravaria a porta no build).
}

export default nextConfig
