import { describe, it, expect, beforeEach } from 'vitest'
import { dadosDemo, definirPerfilDemo, inscricoesPushDemo, registrosDemo, reiniciarDemo, IGREJA_DEMO } from './dadosDemo'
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

describe('dadosDemo, aparelhos de aviso', () => {
  const chaves = { p256dh: 'p', auth: 'a' }
  it('o aparelho passa para quem entrou por último e a outra pessoa perde o acesso', async () => {
    definirPerfilDemo('voluntario')
    await dadosDemo.salvarInscricaoPush('https://push.exemplo.com/x', chaves)
    definirPerfilDemo('lider')
    await dadosDemo.salvarInscricaoPush('https://push.exemplo.com/x', chaves)
    expect(inscricoesPushDemo()).toEqual([{ endpoint: 'https://push.exemplo.com/x', dono: 'lider' }])
  })
  it('ninguém remove o aparelho de outra pessoa', async () => {
    definirPerfilDemo('voluntario')
    await dadosDemo.salvarInscricaoPush('https://push.exemplo.com/x', chaves)
    definirPerfilDemo('lider')
    await dadosDemo.removerInscricaoPush('https://push.exemplo.com/x')
    expect(inscricoesPushDemo()).toHaveLength(1)
    definirPerfilDemo('voluntario')
    await dadosDemo.removerInscricaoPush('https://push.exemplo.com/x')
    expect(inscricoesPushDemo()).toHaveLength(0)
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

describe('dadosDemo, escalas', () => {
  const base = { ministerioId: 'ministerio-louvor', vinculoId: 'vinculo-demo-diego', inicio: new Date('2030-01-06T22:00:00Z'), fim: new Date('2030-01-07T00:00:00Z') }

  it('pessoa já escalada no mesmo evento, local e início é pulada e contada, não duplicada', async () => {
    const ev = await dadosDemo.criarEvento(IGREJA_DEMO.id, 'Culto de domingo, 19h')
    const item = { ...base, eventoId: ev.id, localId: 'local-templo' }
    expect(await dadosDemo.criarItensEscala(IGREJA_DEMO.id, [item])).toEqual({ criados: 1, jaEscalados: 0 })
    expect(await dadosDemo.criarItensEscala(IGREJA_DEMO.id, [item, { ...item, inicio: new Date('2030-01-13T22:00:00Z') }])).toEqual({ criados: 1, jaEscalados: 1 })
    expect(await dadosDemo.criarItensEscala(IGREJA_DEMO.id, [item, item])).toEqual({ criados: 0, jaEscalados: 2 })
    expect(await dadosDemo.listarItensEscala(IGREJA_DEMO.id, new Date('2029-01-01T00:00:00Z'))).toHaveLength(2)
  })

  it('outro local no mesmo horário é permitido', async () => {
    const ev = await dadosDemo.criarEvento(IGREJA_DEMO.id, 'Culto')
    const r = await dadosDemo.criarItensEscala(IGREJA_DEMO.id, [
      { ...base, eventoId: ev.id, localId: 'local-templo' },
      { ...base, eventoId: ev.id, localId: 'local-ensaio' },
    ])
    expect(r).toEqual({ criados: 2, jaEscalados: 0 })
  })

  it('líder só escala o ministério que lidera e só pessoas dele; só o administrador renomeia e apaga evento', async () => {
    definirPerfilDemo('lider')
    const ev = await dadosDemo.criarEvento(IGREJA_DEMO.id, 'Culto')
    const fora = { ...base, eventoId: ev.id, localId: 'local-templo', ministerioId: 'ministerio-recepcao', vinculoId: 'pessoa-elisa' }
    await expect(dadosDemo.criarItensEscala(IGREJA_DEMO.id, [fora])).rejects.toThrow()
    await expect(dadosDemo.criarItensEscala(IGREJA_DEMO.id, [{ ...base, eventoId: ev.id, localId: 'local-templo', vinculoId: 'pessoa-elisa' }])).rejects.toThrow()
    await expect(dadosDemo.renomearEvento(ev.id, 'Outro')).rejects.toThrow()
    await expect(dadosDemo.excluirEvento(ev.id)).rejects.toThrow()
  })
})

describe('dadosDemo, escala iniciada', () => {
  const futuro = (h: number) => new Date(Date.now() + h * 3600_000)

  it('remover item cuja janela abriu e excluir evento com item iniciado são recusados; antes da janela é permitido', async () => {
    const ev = await dadosDemo.criarEvento(IGREJA_DEMO.id, 'Culto')
    const mk = (h: number, local: string) => ({ eventoId: ev.id, localId: local, ministerioId: 'ministerio-louvor', vinculoId: 'vinculo-demo-diego', inicio: futuro(h), fim: futuro(h + 2) })
    await dadosDemo.criarItensEscala(IGREJA_DEMO.id, [mk(0.1, 'local-templo'), mk(5, 'local-ensaio')])
    const itens = await dadosDemo.listarItensEscala(IGREJA_DEMO.id, new Date())
    const aberto = itens.find((i) => i.localId === 'local-templo')!
    const longe = itens.find((i) => i.localId === 'local-ensaio')!
    await expect(dadosDemo.removerItensEscala([aberto.id])).rejects.toThrow('Esta escala já começou e não pode ser alterada')
    await expect(dadosDemo.excluirEvento(ev.id)).rejects.toThrow('Esta escala já começou e não pode ser alterada')
    await dadosDemo.removerItensEscala([longe.id])
    expect(await dadosDemo.listarItensEscala(IGREJA_DEMO.id, new Date())).toHaveLength(1)
  })
})

describe('dadosDemo, check-in pela mesma regra do servidor', () => {
  const TEMPLO = { lat: -26.2433, lng: -48.6384 }

  async function escalarDiego(inicio: Date): Promise<string> {
    definirPerfilDemo('admin')
    const evento = await dadosDemo.criarEvento(IGREJA_DEMO.id, 'Culto de teste')
    await dadosDemo.criarItensEscala(IGREJA_DEMO.id, [
      { eventoId: evento.id, ministerioId: 'ministerio-louvor', vinculoId: 'vinculo-demo-diego', localId: 'local-templo', inicio, fim: new Date(inicio.getTime() + 2 * 3600_000) },
    ])
    definirPerfilDemo('voluntario')
    const { itens } = await dadosDemo.listarMinhasEscalas(IGREJA_DEMO.id, 'vinculo-demo-diego', new Date(0))
    return itens[itens.length - 1].id
  }

  it('no raio não guarda coordenadas; fora guarda', async () => {
    const id = await escalarDiego(new Date(Date.now() + 10 * 60_000))
    await dadosDemo.aceitarTermo(IGREJA_DEMO.id)
    expect(await dadosDemo.fazerCheckin(id, { lat: TEMPLO.lat + 0.018, lng: TEMPLO.lng, precisaoM: 10 })).toMatchObject({ situacao: 'fora_do_local' })
    expect(await dadosDemo.fazerCheckin(id, { ...TEMPLO, precisaoM: 10 })).toEqual({ situacao: 'presente', distanciaM: 0 })
    expect(registrosDemo().map((r) => [r.situacao, r.lat])).toEqual([['fora_do_local', TEMPLO.lat + 0.018], ['presente', null]])
    const { itens } = await dadosDemo.listarMinhasEscalas(IGREJA_DEMO.id, 'vinculo-demo-diego', new Date(0))
    expect(itens[0]).toMatchObject({ entrada: 'presente', eventoNome: 'Culto de teste', localNome: 'Templo principal' })
    expect(itens[0].entradaEm).toBeInstanceOf(Date)
  })

  it('sem o termo, ou com o termo revogado, recusa com sem_termo', async () => {
    const id = await escalarDiego(new Date(Date.now() + 10 * 60_000))
    await expect(dadosDemo.fazerCheckin(id, { ...TEMPLO, precisaoM: 10 })).rejects.toMatchObject({ codigo: 'sem_termo' })
    await dadosDemo.aceitarTermo(IGREJA_DEMO.id)
    await dadosDemo.revogarTermo(IGREJA_DEMO.id)
    await expect(dadosDemo.fazerCheckin(id, { ...TEMPLO, precisaoM: 10 })).rejects.toMatchObject({ codigo: 'sem_termo' })
    expect(registrosDemo()).toHaveLength(0)
  })

  it('outro perfil não registra no item do Diego', async () => {
    const id = await escalarDiego(new Date(Date.now() + 10 * 60_000))
    await dadosDemo.aceitarTermo(IGREJA_DEMO.id)
    definirPerfilDemo('lider')
    await expect(dadosDemo.fazerCheckin(id, { ...TEMPLO, precisaoM: 10 })).rejects.toMatchObject({ codigo: 'item_de_outra_pessoa' })
  })

  it('check-out depois de revogar o termo funciona; novo check-in não', async () => {
    const id = await escalarDiego(new Date(Date.now() + 10 * 60_000))
    await dadosDemo.aceitarTermo(IGREJA_DEMO.id)
    await dadosDemo.fazerCheckin(id, { ...TEMPLO, precisaoM: 10 })
    await dadosDemo.revogarTermo(IGREJA_DEMO.id)
    expect(await dadosDemo.fazerCheckout(id)).toEqual({ situacao: 'encerrada_antes' })
    const outro = await escalarDiego(new Date(Date.now() + 20 * 60_000))
    definirPerfilDemo('voluntario')
    await expect(dadosDemo.fazerCheckin(outro, { ...TEMPLO, precisaoM: 10 })).rejects.toMatchObject({ codigo: 'sem_termo' })
  })

  it('check-out sem entrada devolve sem_entrada', async () => {
    const id = await escalarDiego(new Date(Date.now() + 10 * 60_000))
    await dadosDemo.aceitarTermo(IGREJA_DEMO.id)
    await expect(dadosDemo.fazerCheckout(id)).rejects.toMatchObject({ codigo: 'sem_entrada' })
  })
})
