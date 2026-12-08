// Serviço de push real (biblioteca web-push, protocolo Web Push com VAPID). Só roda na função Netlify.
import { sendNotification, setVapidDetails } from 'web-push'
import type { EnviarPush } from './avisos'

function exigir(nome: string): string {
  const v = process.env[nome]
  if (!v) throw new Error(`Variável de ambiente ausente: ${nome}`)
  return v
}

export function criarEnviarPush(): EnviarPush {
  setVapidDetails(exigir('VAPID_SUBJECT'), exigir('VAPID_PUBLIC_KEY'), exigir('VAPID_PRIVATE_KEY'))
  // a validade (TTL) vem de quem chama: ttlDoAviso em src/servidor/avisos.ts (15 min ou 12 h, conforme o tipo)
  return async (inscricao, carga, { ttl }) => {
    try {
      await sendNotification({ endpoint: inscricao.endpoint, keys: inscricao.chaves }, carga, { TTL: ttl, urgency: 'high' })
      return { ok: true }
    } catch (e) {
      const status = (e as { statusCode?: unknown }).statusCode
      return { ok: false, status: typeof status === 'number' ? status : null }
    }
  }
}
