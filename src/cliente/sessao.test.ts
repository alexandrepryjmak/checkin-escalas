import { describe, it, expect, vi, beforeEach } from 'vitest'
import { encerrarSessao } from './sessao'
import { dadosDemo, definirPerfilDemo, inscricoesPushDemo, reiniciarDemo } from './dadosDemo'
import type { Dados } from './dados'

const ENDERECO_DEMO = 'https://push.demo.invalid/aparelho-demo'

describe('encerrarSessao (modo demonstração)', () => {
  beforeEach(() => {
    reiniciarDemo()
    definirPerfilDemo('voluntario')
  })

  it('remove o aparelho da pessoa e depois sai', async () => {
    await dadosDemo.salvarInscricaoPush(ENDERECO_DEMO, { p256dh: 'p', auth: 'a' })
    const ordem: string[] = []
    await encerrarSessao(dadosDemo, async () => {
      ordem.push(`sair com ${inscricoesPushDemo().length} aparelho(s)`)
    })
    expect(ordem).toEqual(['sair com 0 aparelho(s)'])
  })

  it('se desligar os avisos falhar, ainda sai', async () => {
    const dados = {
      salvarInscricaoPush: vi.fn(),
      removerInscricaoPush: vi.fn(async () => {
        throw new Error('sem rede')
      }),
    } as unknown as Dados
    const sair = vi.fn(async () => undefined)
    await encerrarSessao(dados, sair)
    expect(dados.removerInscricaoPush).toHaveBeenCalledWith(ENDERECO_DEMO)
    expect(sair).toHaveBeenCalledTimes(1)
  })
})
