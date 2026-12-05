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

  it('importação: pula e-mail já cadastrado, cria ministério só para quem entra e reaproveita por caixa e espaços', async () => {
    const r = await dadosDemo.importarPessoas(IGREJA_DEMO.id, [
      { nome: 'Hugo Alves', email: 'hugo@exemplo.com', ministerio: 'Coral' },
      { nome: 'Iara Pires', email: 'iara@exemplo.com', ministerio: '  CORAL ' },
      { nome: 'Jonas Reis', email: 'jonas@exemplo.com', ministerio: 'louvor' },
      { nome: 'Ana de novo', email: 'ANA.souza@exemplo.com', ministerio: 'Teatro' },
    ])
    expect(r).toEqual({ criadas: 3, jaCadastradas: 1, ministeriosCriados: 1 })
    const nomes = (await dadosDemo.listarMinisterios(IGREJA_DEMO.id)).map((m) => m.nome)
    expect(nomes.filter((n) => n.toLowerCase() === 'coral')).toHaveLength(1)
    expect(nomes).not.toContain('Teatro')
    expect((await dadosDemo.importarPessoas(IGREJA_DEMO.id, [{ nome: 'Hugo Alves', email: 'hugo@exemplo.com', ministerio: 'Coral' }])).criadas).toBe(0)
  })

  it('recusa nome de ministério repetido, sem diferenciar caixa e espaços', async () => {
    await expect(dadosDemo.criarMinisterio(IGREJA_DEMO.id, '  louvor ')).rejects.toThrow('Já existe um ministério com este nome')
    const midia = (await dadosDemo.listarMinisterios(IGREJA_DEMO.id)).find((m) => m.nome === 'Mídia')!
    await expect(dadosDemo.renomearMinisterio(midia.id, 'LOUVOR')).rejects.toThrow('Já existe um ministério com este nome')
  })

  it('o último admin ativo não é desativado nem rebaixado; com outro admin, pode', async () => {
    const ana = (await dadosDemo.listarPessoas(IGREJA_DEMO.id)).find((p) => p.id === 'vinculo-demo-ana')!
    await expect(dadosDemo.desativarPessoa(ana.id)).rejects.toThrow('única pessoa administradora ativa')
    await expect(dadosDemo.atualizarPessoa(IGREJA_DEMO.id, ana.id, { ...ana, perfil: 'lider' })).rejects.toThrow('única pessoa administradora ativa')
    await dadosDemo.criarPessoa(IGREJA_DEMO.id, { nome: 'Marta Dias', email: 'marta@exemplo.com', perfil: 'admin', ativo: true, ministerioIds: [] })
    await dadosDemo.desativarPessoa(ana.id)
    expect((await dadosDemo.listarPessoas(IGREJA_DEMO.id)).find((p) => p.id === ana.id)?.ativo).toBe(false)
  })
})
