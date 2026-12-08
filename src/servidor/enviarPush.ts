// Serviço de push real (biblioteca web-push, protocolo Web Push com VAPID). Só roda na função Netlify.
import { sendNotification, setVapidDetails } from 'web-push'
import type { EnviarPush } from './avisos'

function exigir(nome: string): string {
  const v = process.env[nome]
  if (!v) throw new Error(`Variável de ambiente ausente: ${nome}`)
  return v
}

/**
 * Prazo de cada envio. Um serviço de push que não responde vira falha comum (status nulo: a inscrição não é
 * apagada) e não segura a rodada até o limite de 10 s da Netlify. Vai para a biblioteca e, por garantia,
 * também como corrida contra um relógio.
 */
export const PRAZO_ENVIO_MS = 4000

function comPrazo<T>(promessa: Promise<T>, ms: number): Promise<T> {
  let relogio: ReturnType<typeof setTimeout> | undefined
  const prazo = new Promise<never>((_, rejeitar) => {
    relogio = setTimeout(() => rejeitar(new Error('prazo do envio esgotado')), ms)
  })
  return Promise.race([promessa, prazo]).finally(() => clearTimeout(relogio))
}

export function criarEnviarPush(): EnviarPush {
  setVapidDetails(exigir('VAPID_SUBJECT'), exigir('VAPID_PUBLIC_KEY'), exigir('VAPID_PRIVATE_KEY'))
  // a validade (TTL) vem de quem chama: ttlDoAviso em src/servidor/avisos.ts (15 min ou 12 h, conforme o tipo)
  return async (inscricao, carga, { ttl }) => {
    try {
      await comPrazo(
        sendNotification({ endpoint: inscricao.endpoint, keys: inscricao.chaves }, carga, { TTL: ttl, urgency: 'high', timeout: PRAZO_ENVIO_MS }),
        PRAZO_ENVIO_MS,
      )
      return { ok: true }
    } catch (e) {
      const status = (e as { statusCode?: unknown }).statusCode
      return { ok: false, status: typeof status === 'number' ? status : null }
    }
  }
}
