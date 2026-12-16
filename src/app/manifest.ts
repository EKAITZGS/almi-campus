import type { MetadataRoute } from 'next'

// Hace la web instalable en el móvil y el ordenador (icono propio, sin barra del navegador).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'ALMI CAMPUS',
    short_name: 'ALMI',
    description: 'Plataforma del Centro de Estudios Almi',
    start_url: '/',
    display: 'standalone',
    lang: 'es',
    background_color: '#ffffff',
    theme_color: '#32217E',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
  }
}
