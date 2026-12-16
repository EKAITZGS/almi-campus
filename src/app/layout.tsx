import type { Metadata } from 'next'
import { Ubuntu } from 'next/font/google'
import './globals.css'
import { RegisterSW } from '@/components/RegisterSW'

const ubuntu = Ubuntu({ variable: '--font-ubuntu', subsets: ['latin'], weight: ['400', '500', '700'] })

export const metadata: Metadata = {
  title: 'ALMI CAMPUS',
  description: 'Plataforma del Centro de Estudios Almi',
  robots: { index: false, follow: false },
  icons: { icon: '/icon.svg', apple: '/icon.svg' },
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="es" className={ubuntu.variable}>
      <body>{children}<RegisterSW /></body>
    </html>
  )
}
