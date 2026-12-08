/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { nomeCurto } from './src/shared/nomeApp'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const nome = env.VITE_NOME_APP || 'Check-in de Escalas'
  return {
    plugins: [
      react(),
      // service worker próprio (src/sw.ts): a lista de arquivos do build entra em self.__WB_MANIFEST
      VitePWA({
        strategies: 'injectManifest',
        srcDir: 'src',
        filename: 'sw.ts',
        injectRegister: false,
        manifestFilename: 'manifest.webmanifest',
        includeAssets: ['icons/apple-touch-icon.png'],
        // a área do administrador (planilhas, mapa) é pesada e só carrega sob demanda: fora do cache do celular
        injectManifest: {
          globPatterns: ['**/*.{js,css,html,png,svg,webmanifest}'],
          globIgnores: [
            '**/exceljs*', '**/Configuracoes-*', '**/Escalas-*',
            // painel, relatórios e exportações (PDF, PowerPoint e as dependências opcionais do jspdf)
            '**/jspdf*', '**/pptxgen*', '**/html2canvas*', '**/purify*', '**/index.es-*', '**/PainelIndicadores-*', '**/Relatorios-*',
            '**/pacote-*', '**/usarAnalise-*', '**/excel-*', '**/pdf-*', '**/pptx-*',
          ],
        },
        manifest: {
          name: nome,
          // rótulo sob o ícone: segue VITE_NOME_APP (inteiro, primeira palavra ou começo do nome)
          short_name: nomeCurto(nome),
          description: 'Confirmação de chegada dos voluntários nas escalas.',
          lang: 'pt-BR',
          dir: 'ltr',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          theme_color: '#141414',
          background_color: '#f5f5dc',
          icons: [
            { src: '/icons/icone-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: '/icons/icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: '/icons/icone-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
      }),
    ],
    server: { port: 5173, strictPort: true },
    test: {
      environment: 'jsdom',
      include: ['src/**/*.test.{ts,tsx}', 'tests/**/*.test.{ts,tsx}'],
    },
  }
})
