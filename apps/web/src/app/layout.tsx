import type { Metadata } from 'next'
import { Geist } from 'next/font/google'
import { AppShell } from '@/components/app-shell'
import { Providers } from './providers'
import './globals.css'

const geist = Geist({ subsets: ['latin'], variable: '--font-geist-sans' })

export const metadata: Metadata = {
  title: 'meu-editor — estúdio de mídia',
  description: 'Campanhas, roteiros, thumbnails, vídeos e renders em um só lugar.'
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`dark ${geist.variable}`}>
      <body>
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  )
}
