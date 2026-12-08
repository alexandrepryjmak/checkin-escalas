/// <reference lib="webworker" />
// Service worker do app: guarda a casca do app (arquivos gerados no build) e trata os avisos push.
// Nunca guarda em cache as funções Netlify nem o Supabase: só o que o build lista entra no cache, e
// nenhuma rota de cache em tempo de execução existe, então todo o resto vai direto para a rede.
import { clientsClaim } from 'workbox-core'
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import { lerCarga, opcoesNotificacao, urlDoApp } from './shared/cargaAviso'

declare const self: ServiceWorkerGlobalScope

self.skipWaiting()
clientsClaim()
cleanupOutdatedCaches()
precacheAndRoute(self.__WB_MANIFEST)

// navegação offline cai na casca do app, menos o que é da Netlify (funções) ou de outro domínio
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html'), { denylist: [/^\/\.netlify\//] }))

self.addEventListener('push', (evento) => {
  let texto: string | null = null
  try {
    texto = evento.data ? evento.data.text() : null
  } catch {
    texto = null
  }
  const carga = lerCarga(texto)
  // todo push precisa mostrar uma notificação (o iPhone cancela a assinatura de quem não mostra)
  evento.waitUntil(
    // requireInteraction, vibrate e renotify não estão em todos os tipos de NotificationOptions: o navegador ignora o que não conhece
    self.registration.showNotification(carga.titulo, opcoesNotificacao(carga) as NotificationOptions),
  )
})

self.addEventListener('notificationclick', (evento) => {
  evento.notification.close()
  const url = new URL(urlDoApp((evento.notification.data as { url?: unknown } | null)?.url), self.location.origin).href
  evento.waitUntil(
    (async () => {
      const janelas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const aberta = janelas.find((j) => new URL(j.url).origin === self.location.origin)
      if (aberta) {
        try {
          const focada = await aberta.focus()
          await focada.navigate(url)
          return
        } catch {
          // janela que não deixa navegar: abre uma nova
        }
      }
      await self.clients.openWindow(url)
    })(),
  )
})
