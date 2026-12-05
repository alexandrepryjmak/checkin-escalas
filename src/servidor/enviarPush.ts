// Serviço de push real (biblioteca web-push, protocolo Web Push com VAPID). Só roda na função Netlify.
import { sendNotification, setVapidDetails } from 'web-push'
import type { EnviarPush } from './avisos'

function exigir(nome: string): string {
  const v = process.env[nome]
  if (!v) throw new Error(`Variável de ambiente ausente: ${nome}`)
  return v
}

/** Tempo que o serviço de push guarda o aviso se o aparelho estiver sem rede: 15 min, depois ele perde a graça. */
const TTL_SEGUNDOS = 900

export function criarEnviarPush(): EnviarPush {
  setVapidDetails(exigir('VAPID_SUBJECT'), exigir('VAPID_PUBLIC_KEY'), exigir('VAPID_PRIVATE_KEY'))
  return async (inscricao, carga) => {
    try {
      await sendNotification({ endpoint: inscricao.endpoint, keys: inscricao.chaves }, carga, { TTL: TTL_SEGUNDOS, urgency: 'high' })
      return { ok: true }
    } catch (e) {
      const status = (e as { statusCode?: unknown }).statusCode
      return { ok: false, status: typeof status === 'number' ? status : null }
    }
  }
}
