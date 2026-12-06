/** Notificação mostrada pelo service worker. Mesma forma que o servidor envia (src/servidor/avisos.ts). */
export type CargaNotificacao = { titulo: string; corpo: string; url: string }

export const CARGA_GENERICA: CargaNotificacao = { titulo: 'Sua escala', corpo: 'Você tem uma escala agora. Abra o app.', url: '/' }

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
    const { titulo, corpo, url } = c as Record<string, unknown>
    if (typeof titulo !== 'string' || typeof corpo !== 'string' || titulo === '' || corpo === '') return CARGA_GENERICA
    return { titulo, corpo, url: urlDoApp(url) }
  } catch {
    return CARGA_GENERICA
  }
}
