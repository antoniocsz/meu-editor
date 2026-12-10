import type { NextConfig } from 'next'

const apiUrl = process.env.API_URL ?? 'http://127.0.0.1:3000'

const nextConfig: NextConfig = {
  transpilePackages: ['@saas/contracts', '@saas/api-client'],
  allowedDevOrigins: ['127.0.0.1'],
  agentRules: false,
  // O indicador do Next aparecia por cima da sidebar no app desktop.
  devIndicators: false,
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiUrl}/api/:path*` }]
  }
}

export default nextConfig
