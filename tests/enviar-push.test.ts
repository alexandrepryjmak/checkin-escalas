import { describe, it, expect, vi, beforeEach } from 'vitest'

const { enviar, definir } = vi.hoisted(() => ({ enviar: vi.fn(), definir: vi.fn() }))
vi.mock('web-push', () => ({ sendNotification: enviar, setVapidDetails: definir }))

import { criarEnviarPush, PRAZO_ENVIO_MS } from '../src/servidor/enviarPush'

const inscricao = { endpoint: 'https://push.exemplo.com/a', chaves: { p256dh: 'p', auth: 'a' } }

beforeEach(() => {
  enviar.mockReset()
  definir.mockReset()
  vi.stubEnv('VAPID_SUBJECT', 'mailto:contato@exemplo.com')
  vi.stubEnv('VAPID_PUBLIC_KEY', 'pub')
  vi.stubEnv('VAPID_PRIVATE_KEY', 'priv')
})

describe('criarEnviarPush (web-push)', () => {
  it('configura o VAPID e envia a carga com as chaves da inscrição', async () => {
    enviar.mockResolvedValue({ statusCode: 201 })
    const r = await criarEnviarPush()(inscricao, '{"titulo":"x"}', { ttl: 900 })
    expect(r).toEqual({ ok: true })
    expect(definir).toHaveBeenCalledWith('mailto:contato@exemplo.com', 'pub', 'priv')
    expect(enviar).toHaveBeenCalledWith({ endpoint: inscricao.endpoint, keys: inscricao.chaves }, '{"titulo":"x"}', expect.objectContaining({ TTL: 900, urgency: 'high' }))
  })
  it('usa a validade pedida (12 h para escalado e véspera)', async () => {
    enviar.mockResolvedValue({ statusCode: 201 })
    await criarEnviarPush()(inscricao, '{}', { ttl: 43_200 })
    expect(enviar).toHaveBeenCalledWith(expect.anything(), '{}', expect.objectContaining({ TTL: 43_200 }))
  })
  it('devolve o status do serviço de push quando ele recusa, sem lançar', async () => {
    enviar.mockRejectedValue(Object.assign(new Error('gone'), { statusCode: 410 }))
    expect(await criarEnviarPush()(inscricao, '{}', { ttl: 900 })).toEqual({ ok: false, status: 410 })
  })
  it('falha de rede devolve status nulo', async () => {
    enviar.mockRejectedValue(new Error('ECONNREFUSED'))
    expect(await criarEnviarPush()(inscricao, '{}', { ttl: 900 })).toEqual({ ok: false, status: null })
  })
  it('passa o prazo de 4 s à biblioteca', async () => {
    enviar.mockResolvedValue({ statusCode: 201 })
    await criarEnviarPush()(inscricao, '{}', { ttl: 900 })
    expect(PRAZO_ENVIO_MS).toBe(4000)
    expect(enviar).toHaveBeenCalledWith(expect.anything(), '{}', expect.objectContaining({ timeout: 4000 }))
  })
  it('serviço de push que não responde vira falha comum depois de 4 s (status nulo, a inscrição não é apagada)', async () => {
    vi.useFakeTimers()
    try {
      enviar.mockReturnValue(new Promise(() => undefined))
      const promessa = criarEnviarPush()(inscricao, '{}', { ttl: 900 })
      let resultado: unknown = 'pendente'
      void promessa.then((r) => (resultado = r))
      await vi.advanceTimersByTimeAsync(3999)
      expect(resultado).toBe('pendente')
      await vi.advanceTimersByTimeAsync(1)
      expect(resultado).toEqual({ ok: false, status: null })
    } finally {
      vi.useRealTimers()
    }
  })
  it('sem as variáveis VAPID falha ao montar, com mensagem clara', () => {
    vi.stubEnv('VAPID_PRIVATE_KEY', '')
    expect(() => criarEnviarPush()).toThrow('VAPID_PRIVATE_KEY')
  })
})
