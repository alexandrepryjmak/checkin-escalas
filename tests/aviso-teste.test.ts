import { describe, it, expect, beforeEach } from 'vitest'
import { CARGA_TESTE, enviarAvisoTeste, tratarPedidoAvisoTeste } from '../src/servidor/avisoTeste'
import type { EnviarPush, ResultadoPush } from '../src/servidor/avisos'
import { criarBancoAvisosMemoria, type BancoAvisosMemoria } from '../src/servidor/bancoAvisosMemoria'

const DIEGO = 'usuario-diego'
const ELISA = 'usuario-elisa'
const assin = (n: string) => ({ endpoint: `https://push.exemplo.com/${n}`, chaves: { p256dh: `p-${n}`, auth: `a-${n}` } })

type Envio = { endpoint: string; carga: unknown; ttl: number }
function remetente(resultados: Record<string, ResultadoPush> = {}) {
  const envios: Envio[] = []
  const enviar: EnviarPush = async (inscricao, carga, { ttl }) => {
    envios.push({ endpoint: inscricao.endpoint, carga: JSON.parse(carga), ttl })
    return resultados[inscricao.endpoint] ?? { ok: true }
  }
  return { enviar, envios }
}

let banco: BancoAvisosMemoria
beforeEach(() => {
  banco = criarBancoAvisosMemoria()
  banco.inscricoes.push({ usuarioId: DIEGO, ...assin('diego-celular') }, { usuarioId: DIEGO, ...assin('diego-tablet') }, { usuarioId: ELISA, ...assin('elisa') })
})

describe('enviarAvisoTeste', () => {
  it('manda o aviso de teste só para os aparelhos de quem pediu e conta os que receberam', async () => {
    const { enviar, envios } = remetente()
    expect(await enviarAvisoTeste(banco, enviar, DIEGO)).toEqual({ aparelhos: 2 })
    expect(envios.map((e) => e.endpoint).sort()).toEqual(['https://push.exemplo.com/diego-celular', 'https://push.exemplo.com/diego-tablet'])
    expect(envios[0].carga).toEqual(CARGA_TESTE)
    expect(envios[0].ttl).toBe(900)
  })
  it('aparelho que não existe mais é removido e não conta', async () => {
    const { enviar } = remetente({ 'https://push.exemplo.com/diego-tablet': { ok: false, status: 410 } })
    expect(await enviarAvisoTeste(banco, enviar, DIEGO)).toEqual({ aparelhos: 1 })
    expect(banco.inscricoes.map((i) => i.endpoint)).not.toContain('https://push.exemplo.com/diego-tablet')
  })
  it('sem aparelho cadastrado, zero', async () => {
    const { enviar, envios } = remetente()
    expect(await enviarAvisoTeste(banco, enviar, 'usuario-sem-aparelho')).toEqual({ aparelhos: 0 })
    expect(envios).toHaveLength(0)
  })
  it('falha de um aparelho não para o outro', async () => {
    const enviar: EnviarPush = async (i) => {
      if (i.endpoint.endsWith('diego-celular')) throw new Error('rede caiu')
      return { ok: true }
    }
    expect(await enviarAvisoTeste(banco, enviar, DIEGO)).toEqual({ aparelhos: 1 })
  })
})

let relogio = new Date('2026-12-13T12:00:00Z')

describe('tratarPedidoAvisoTeste', () => {
  beforeEach(() => {
    relogio = new Date('2026-12-13T12:00:00Z')
  })
  const pedido = (metodo = 'POST') => new Request('https://exemplo.netlify.app/.netlify/functions/aviso-teste', { method: metodo, headers: { Authorization: 'Bearer token' } })
  const deps = (autenticado: string | null) => {
    const { enviar, envios } = remetente()
    return {
      envios,
      d: {
        banco,
        enviar,
        agora: () => relogio,
        autenticar: async () => {
          if (!autenticado) throw new Error('nao_autenticado')
          return { usuarioId: autenticado, email: 'x@exemplo.com' }
        },
      },
    }
  }

  it('sem token válido devolve 401 e não envia nada', async () => {
    const { d, envios } = deps(null)
    const r = await tratarPedidoAvisoTeste(pedido(), d)
    expect(r.status).toBe(401)
    expect(await r.json()).toEqual({ erro: 'nao_autenticado' })
    expect(envios).toHaveLength(0)
  })
  it('só aceita POST', async () => {
    const { d } = deps(DIEGO)
    expect((await tratarPedidoAvisoTeste(pedido('GET'), d)).status).toBe(405)
  })
  it('o usuário vem do token: Diego recebe nos aparelhos dele, nunca nos de Elisa', async () => {
    const { d, envios } = deps(DIEGO)
    const r = await tratarPedidoAvisoTeste(pedido(), d)
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ aparelhos: 2 })
    expect(envios.map((e) => e.endpoint)).not.toContain('https://push.exemplo.com/elisa')
  })

  it('um teste a cada 30 s por pessoa: antes disso recusa com 429, diz quanto falta e não envia', async () => {
    const { d, envios } = deps(DIEGO)
    expect((await tratarPedidoAvisoTeste(pedido(), d)).status).toBe(200)
    relogio = new Date('2026-12-13T12:00:10Z')
    const r = await tratarPedidoAvisoTeste(pedido(), d)
    expect(r.status).toBe(429)
    expect(await r.json()).toEqual({ erro: 'aguarde', segundos: 20 })
    expect(envios).toHaveLength(2)
    relogio = new Date('2026-12-13T12:00:30Z')
    expect((await tratarPedidoAvisoTeste(pedido(), d)).status).toBe(200)
    expect(envios).toHaveLength(4)
  })
  it('o intervalo de uma pessoa não barra outra', async () => {
    const diego = deps(DIEGO)
    await tratarPedidoAvisoTeste(pedido(), diego.d)
    const elisa = deps(ELISA)
    expect((await tratarPedidoAvisoTeste(pedido(), elisa.d)).status).toBe(200)
  })
})
