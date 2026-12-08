/** Notificação mostrada pelo service worker. Mesma forma que o servidor envia (src/servidor/avisos.ts). */
/** `tag` é única por item e tipo: um aviso novo do mesmo tipo substitui o anterior, os de tipos diferentes convivem. */
export type CargaNotificacao = { titulo: string; corpo: string; url: string; tag: string }

export const CARGA_GENERICA: CargaNotificacao = { titulo: 'Sua escala', corpo: 'Você tem uma escala agora. Abra o app.', url: '/', tag: '/' }

const MAX_TAG = 200

/** Só caminhos do próprio app: uma carga nunca leva a pessoa para outro site. */
export function urlDoApp(url: unknown): string {
  if (typeof url !== 'string' || !url.startsWith('/') || url.startsWith('//') || url.includes('\\')) return '/'
  return url
}

/** Lê o texto recebido no push. Faltando ou malformado, devolve a mensagem genérica. */
export function lerCarga(texto: string | null | undefined): CargaNotificacao {
  if (!texto) return CARGA_GENERICA
  try {
    const c: unknown = JSON.parse(texto)
    if (typeof c !== 'object' || c === null) return CARGA_GENERICA
    const { titulo, corpo, url, tag } = c as Record<string, unknown>
    if (typeof titulo !== 'string' || typeof corpo !== 'string' || titulo === '' || corpo === '') return CARGA_GENERICA
    const destino = urlDoApp(url)
    return { titulo, corpo, url: destino, tag: typeof tag === 'string' && tag !== '' && tag.length <= MAX_TAG ? tag : destino }
  } catch {
    return CARGA_GENERICA
  }
}

/** Opções de showNotification: fica na tela até a pessoa tocar, vibra e avisa de novo quando a tag se repete. */
export function opcoesNotificacao(c: CargaNotificacao) {
  return {
    body: c.corpo,
    icon: '/icons/icone-192.png',
    badge: '/icons/icone-192.png',
    tag: c.tag,
    renotify: true,
    requireInteraction: true,
    vibrate: [200, 100, 200],
    data: { url: c.url },
  }
}
