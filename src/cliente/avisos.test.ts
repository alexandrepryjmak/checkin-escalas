import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { ativarAvisos, consultarEstado, desativarAvisos, chaveParaBytes, textoResultadoTeste } from './avisos'
import type { Dados } from './dados'

// os testes valem para o app real (Supabase), não para a demonstração
vi.mock('./demo', async (original) => ({ ...(await original<typeof import('./demo')>()), MODO_DEMO: false }))

// chave pública de exemplo (65 bytes em base64 url, formato VAPID)
const CHAVE = 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U'
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1'
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36'

type Ambiente = { ua?: string; standalone?: boolean; permissao?: NotificationPermission; resposta?: NotificationPermission; suporte?: boolean; inscricao?: object | null }

function montar(a: Ambiente = {}) {
  const inscricao = {
    endpoint: 'https://push.exemplo.com/aparelho',
    toJSON: () => ({ endpoint: 'https://push.exemplo.com/aparelho', keys: { p256dh: 'p-chave', auth: 'a-chave' } }),
    unsubscribe: vi.fn(async () => true),
  }
  let atual: typeof inscricao | null = a.inscricao === undefined ? null : (a.inscricao as typeof inscricao | null)
  const subscribe = vi.fn(async () => (atual = inscricao))
  const registro = { pushManager: { subscribe, getSubscription: vi.fn(async () => atual) } }
  const requestPermission = vi.fn(async () => a.resposta ?? 'granted')
  Object.defineProperty(navigator, 'userAgent', { value: a.ua ?? ANDROID, configurable: true })
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('standalone') && !!a.standalone }))
  if (a.suporte === false) {
    Object.defineProperty(navigator, 'serviceWorker', { value: undefined, configurable: true })
    vi.stubGlobal('Notification', undefined)
  } else {
    Object.defineProperty(navigator, 'serviceWorker', {
      value: { register: vi.fn(async () => registro), ready: Promise.resolve(registro), getRegistration: vi.fn(async () => registro) },
      configurable: true,
    })
    vi.stubGlobal('Notification', { permission: a.permissao ?? 'default', requestPermission })
    vi.stubGlobal('PushManager', class {})
  }
  const dados = { salvarInscricaoPush: vi.fn(async () => undefined), removerInscricaoPush: vi.fn(async () => undefined) } as unknown as Dados
  return { dados, requestPermission, subscribe, inscricao }
}

beforeEach(() => vi.stubEnv('VITE_VAPID_PUBLIC_KEY', CHAVE))
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  Object.defineProperty(navigator, 'serviceWorker', { value: undefined, configurable: true })
})

describe('ativarAvisos', () => {
  it('iPhone fora do app instalado: instalar_primeiro, sem pedir permissão', async () => {
    const { dados, requestPermission } = montar({ ua: IPHONE, standalone: false })
    expect(await ativarAvisos(dados)).toBe('instalar_primeiro')
    expect(requestPermission).not.toHaveBeenCalled()
  })

  it('iPhone com o app instalado segue e ativa', async () => {
    const { dados, requestPermission } = montar({ ua: IPHONE, standalone: true })
    expect(await ativarAvisos(dados)).toBe('ativo')
    expect(requestPermission).toHaveBeenCalledTimes(1)
  })

  it('navegador sem push devolve sem_suporte', async () => {
    const { dados } = montar({ suporte: false })
    expect(await ativarAvisos(dados)).toBe('sem_suporte')
  })

  it('sem a chave VAPID configurada devolve sem_suporte e não pede permissão', async () => {
    vi.stubEnv('VITE_VAPID_PUBLIC_KEY', '')
    const { dados, requestPermission } = montar()
    expect(await ativarAvisos(dados)).toBe('sem_suporte')
    expect(requestPermission).not.toHaveBeenCalled()
  })

  it('permissão já bloqueada devolve negado sem perguntar de novo', async () => {
    const { dados, requestPermission } = montar({ permissao: 'denied' })
    expect(await ativarAvisos(dados)).toBe('negado')
    expect(requestPermission).not.toHaveBeenCalled()
  })

  it('pessoa nega na pergunta do navegador: negado e nada é gravado', async () => {
    const { dados, subscribe } = montar({ resposta: 'denied' })
    expect(await ativarAvisos(dados)).toBe('negado')
    expect(subscribe).not.toHaveBeenCalled()
    expect(dados.salvarInscricaoPush).not.toHaveBeenCalled()
  })

  it('permissão concedida: assina com a chave VAPID e grava o aparelho pela porta de dados', async () => {
    const { dados, subscribe } = montar()
    expect(await ativarAvisos(dados)).toBe('ativo')
    const opcoes = (subscribe.mock.calls[0] as unknown as [{ userVisibleOnly: boolean; applicationServerKey: Uint8Array }])[0]
    expect(opcoes.userVisibleOnly).toBe(true)
    expect(opcoes.applicationServerKey).toEqual(chaveParaBytes(CHAVE))
    expect(opcoes.applicationServerKey).toHaveLength(65)
    expect(dados.salvarInscricaoPush).toHaveBeenCalledWith('https://push.exemplo.com/aparelho', { p256dh: 'p-chave', auth: 'a-chave' })
  })
})

describe('consultarEstado', () => {
  it('não pede permissão nunca', async () => {
    const { requestPermission } = montar()
    expect(await consultarEstado()).toBe('inativo')
    expect(requestPermission).not.toHaveBeenCalled()
  })
  it('iPhone fora do app: instalar_primeiro', async () => {
    montar({ ua: IPHONE })
    expect(await consultarEstado()).toBe('instalar_primeiro')
  })
  it('bloqueado: negado. Concedido com aparelho gravado: ativo. Concedido sem aparelho: inativo', async () => {
    montar({ permissao: 'denied' })
    expect(await consultarEstado()).toBe('negado')
    montar({ permissao: 'granted', inscricao: {} })
    expect(await consultarEstado()).toBe('ativo')
    montar({ permissao: 'granted', inscricao: null })
    expect(await consultarEstado()).toBe('inativo')
  })
  it('sem suporte', async () => {
    montar({ suporte: false })
    expect(await consultarEstado()).toBe('sem_suporte')
  })
})

describe('desativarAvisos', () => {
  it('remove o aparelho no banco e cancela a assinatura', async () => {
    const m = montar({ permissao: 'granted' })
    await m.subscribe()
    await desativarAvisos(m.dados)
    expect(m.dados.removerInscricaoPush).toHaveBeenCalledWith('https://push.exemplo.com/aparelho')
    expect(m.inscricao.unsubscribe).toHaveBeenCalled()
  })
  it('sem assinatura não faz nada e não falha', async () => {
    const m = montar({ permissao: 'granted' })
    await desativarAvisos(m.dados)
    expect(m.dados.removerInscricaoPush).not.toHaveBeenCalled()
  })
})

describe('textoResultadoTeste', () => {
  it('diz quantos aparelhos receberam, no singular e no plural, e orienta quando nenhum recebeu', () => {
    expect(textoResultadoTeste(1)).toBe('Aviso de teste enviado para 1 aparelho.')
    expect(textoResultadoTeste(2)).toBe('Aviso de teste enviado para 2 aparelhos.')
    expect(textoResultadoTeste(0)).toBe('Nenhum aparelho recebeu o aviso. Desative e ative os avisos de novo.')
  })
})
