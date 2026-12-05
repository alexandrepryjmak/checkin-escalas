import { describe, it, expect, beforeEach } from 'vitest'
import { dadosDemo, definirPerfilDemo, reiniciarDemo, IGREJA_DEMO } from './dadosDemo'
import { PERFIS } from './demo'

beforeEach(() => reiniciarDemo())

describe('dadosDemo.carregarSessao', () => {
  it('cada perfil de demonstração entra na igreja Transforme com o perfil certo', async () => {
    for (const p of PERFIS.filter((x) => x.id !== 'dono')) {
      definirPerfilDemo(p.id)
      const { vinculos, dono } = await dadosDemo.carregarSessao()
      expect(dono).toBe(false)
      expect(vinculos).toHaveLength(1)
      expect(vinculos[0].perfil).toBe(p.id)
      expect(vinculos[0].igrejaNome).toBe('Transforme')
    }
  })
  it('o dono da plataforma não tem vínculo e é dono', async () => {
    definirPerfilDemo('dono')
    expect(await dadosDemo.carregarSessao()).toEqual({ vinculos: [], dono: true })
  })
})

describe('dadosDemo, termo', () => {
  it('começa sem aceite, aceita e revoga', async () => {
    expect(await dadosDemo.termoAceito(IGREJA_DEMO.id)).toBe(false)
    await dadosDemo.aceitarTermo(IGREJA_DEMO.id)
    expect(await dadosDemo.termoAceito(IGREJA_DEMO.id)).toBe(true)
    await dadosDemo.revogarTermo(IGREJA_DEMO.id)
    expect(await dadosDemo.termoAceito(IGREJA_DEMO.id)).toBe(false)
  })
})

describe('dadosDemo, configurações', () => {
  it('começa com registros inventados da igreja Transforme', async () => {
    expect((await dadosDemo.listarPessoas(IGREJA_DEMO.id)).map((p) => p.nome)).toContain('Ana Souza')
    expect((await dadosDemo.listarMinisterios(IGREJA_DEMO.id)).length).toBeGreaterThan(0)
    expect((await dadosDemo.lerRegras(IGREJA_DEMO.id)).raioPadraoM).toBe(100)
  })

  it('e-mail é normalizado e único na igreja, mesmo entre inativos', async () => {
    const nova = { nome: 'Gabriel Costa', email: ' Gabriel@Exemplo.com ', perfil: 'voluntario' as const, ativo: true, ministerioIds: [] }
    const criada = await dadosDemo.criarPessoa(IGREJA_DEMO.id, nova)
    expect(criada.email).toBe('gabriel@exemplo.com')
    await expect(dadosDemo.criarPessoa(IGREJA_DEMO.id, { ...nova, email: 'GABRIEL@exemplo.com' })).rejects.toThrow('Este e-mail já está cadastrado')
    await expect(dadosDemo.criarPessoa(IGREJA_DEMO.id, { ...nova, email: 'fabio.nunes@exemplo.com' })).rejects.toThrow('Este e-mail já está cadastrado')
  })

  it('desativar mantém a pessoa na lista, só com ativo = false', async () => {
    await dadosDemo.desativarPessoa('vinculo-demo-diego')
    const diego = (await dadosDemo.listarPessoas(IGREJA_DEMO.id)).find((p) => p.id === 'vinculo-demo-diego')
    expect(diego?.ativo).toBe(false)
  })

  it('o registro lista a ação mais recente primeiro e reiniciarDemo limpa tudo', async () => {
    await dadosDemo.registrarAcao(IGREJA_DEMO.id, 'Local criado', 'Salão')
    await dadosDemo.registrarAcao(IGREJA_DEMO.id, 'Local excluído', 'Salão')
    const log = await dadosDemo.listarLog(IGREJA_DEMO.id)
    expect(log.map((e) => e.acao)).toEqual(['Local excluído', 'Local criado'])
    expect(log[0].quem).toBe('Ana Souza')
    reiniciarDemo()
    expect(await dadosDemo.listarLog(IGREJA_DEMO.id)).toEqual([])
  })

  it('importação em lote recusa e-mail que já existe e não grava nada', async () => {
    const antes = (await dadosDemo.listarPessoas(IGREJA_DEMO.id)).length
    const base = { perfil: 'voluntario' as const, ativo: true, ministerioIds: [] }
    await expect(
      dadosDemo.criarPessoasEmLote(IGREJA_DEMO.id, [
        { ...base, nome: 'Novo', email: 'novo@exemplo.com' },
        { ...base, nome: 'Ana de novo', email: 'ana.souza@exemplo.com' },
      ]),
    ).rejects.toThrow('Este e-mail já está cadastrado')
    expect((await dadosDemo.listarPessoas(IGREJA_DEMO.id)).length).toBe(antes)
  })
})
