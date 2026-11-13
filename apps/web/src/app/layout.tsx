import type { Metadata } from 'next'
import { Anton, Archivo_Black, Bebas_Neue, Geist } from 'next/font/google'
import { AppShell } from '@/components/app-shell'
import './globals.css'

const geist = Geist({ subsets: ['latin'], variable: '--font-geist-sans' })
// Fontes display do editor de thumbnail. As três famílias só têm o peso 400 real;
// o canvas resolve a família pela variável e o "weight" do config fica no 400 nelas.
const bebas = Bebas_Neue({ subsets: ['latin'], weight: '400', variable: '--font-bebas' })
const anton = Anton({ subsets: ['latin'], weight: '400', variable: '--font-anton' })
const archivo = Archivo_Black({ subsets: ['latin'], weight: '400', variable: '--font-archivo' })

export const metadata: Metadata = {
  title: 'meu-editor — estúdio de mídia',
  description: 'Campanhas, roteiros, thumbnails, vídeos e renders em um só lugar.'
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="pt-BR"
      className={`dark ${geist.variable} ${bebas.variable} ${anton.variable} ${archivo.variable}`}
    >
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  )
}
