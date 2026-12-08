import { describe, it, expect, beforeEach } from 'vitest'
import { dadosDemo, definirPerfilDemo, inscricoesPushDemo, registrosDemo, reiniciarDemo, IGREJA_DEMO } from './dadosDemo'
import { PERFIS } from './demo'

beforeEach(() => reiniciarDemo())

/** Registros criados pelo teste, sem os do histórico inventado da demonstração (ids hist-). */
const registrosDoTeste = () => registrosDemo().filter((r) => !r.itemId.startsWith('hist-'))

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
  it('o aviso de teste simula a entrega nos aparelhos de quem pediu', async () => {
    definirPerfilDemo('voluntario')
    expect(await dadosDemo.enviarAvisoTeste()).toBe(0)
    await dadosDemo.salvarInscricaoPush('https://push.exemplo.com/x', chaves)
    expect(await dadosDemo.enviarAvisoTeste()).toBe(1)
    definirPerfilDemo('lider')
    expect(await dadosDemo.enviarAvisoTeste()).toBe(0)
  })
  it('um aviso de teste a cada 30 s, como no servidor', async () => {
    definirPerfilDemo('voluntario')
    await dadosDemo.salvarInscricaoPush('https://push.exemplo.com/y', chaves)
    expect(await dadosDemo.enviarAvisoTeste()).toBe(1)
    await expect(dadosDemo.enviarAvisoTeste()).rejects.toThrow(/^Aguarde \d+ segundos? para enviar outro aviso de teste\.$/)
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

describe('dadosDemo, chegada pela mesma regra do servidor', () => {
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

  it('nenhum registro guarda coordenadas; de longe fica só a distância arredondada', async () => {
    const id = await escalarDiego(new Date(Date.now() + 10 * 60_000))
    await dadosDemo.aceitarTermo(IGREJA_DEMO.id)
    expect(await dadosDemo.fazerCheckin(id, { lat: TEMPLO.lat + 0.018, lng: TEMPLO.lng, precisaoM: 10 })).toMatchObject({ situacao: 'fora_do_local' })
    expect(await dadosDemo.fazerCheckin(id, { ...TEMPLO, precisaoM: 10 })).toEqual({ situacao: 'presente' })
    expect(registrosDoTeste().map((r) => [r.situacao, r.distanciaM])).toEqual([['fora_do_local', 2000], ['presente', null]])
    expect(JSON.stringify(registrosDemo())).not.toMatch(/lat|lng|precisao|-26\.|-48\./)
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
    expect(registrosDoTeste()).toHaveLength(0)
  })

  it('outro perfil não registra no item do Diego', async () => {
    const id = await escalarDiego(new Date(Date.now() + 10 * 60_000))
    await dadosDemo.aceitarTermo(IGREJA_DEMO.id)
    definirPerfilDemo('lider')
    await expect(dadosDemo.fazerCheckin(id, { ...TEMPLO, precisaoM: 10 })).rejects.toMatchObject({ codigo: 'item_de_outra_pessoa' })
  })

  it('a saída depois de revogar o termo funciona; nova chegada não', async () => {
    const id = await escalarDiego(new Date(Date.now() + 10 * 60_000))
    await dadosDemo.aceitarTermo(IGREJA_DEMO.id)
    await dadosDemo.fazerCheckin(id, { ...TEMPLO, precisaoM: 10 })
    await dadosDemo.revogarTermo(IGREJA_DEMO.id)
    expect(await dadosDemo.fazerCheckout(id)).toEqual({ situacao: 'encerrada_antes' })
    const outro = await escalarDiego(new Date(Date.now() + 20 * 60_000))
    definirPerfilDemo('voluntario')
    await expect(dadosDemo.fazerCheckin(outro, { ...TEMPLO, precisaoM: 10 })).rejects.toMatchObject({ codigo: 'sem_termo' })
  })

  it('a saída sem chegada devolve sem_entrada', async () => {
    const id = await escalarDiego(new Date(Date.now() + 10 * 60_000))
    await dadosDemo.aceitarTermo(IGREJA_DEMO.id)
    await expect(dadosDemo.fazerCheckout(id)).rejects.toMatchObject({ codigo: 'sem_entrada' })
  })
})

describe('dadosDemo, quem já chegou', () => {
  const TEMPLO = { lat: -26.2433, lng: -48.6384 }
  const dia = new Date(Date.now() + 10 * 60_000)
  const de = new Date(dia.getTime() - 3600_000)
  const ate = new Date(dia.getTime() + 3 * 3600_000)

  /** Diego (Louvor) e Elisa (Recepção) escalados; Diego toca em Cheguei de longe. */
  async function prepararForaDoLocal(): Promise<void> {
    definirPerfilDemo('admin')
    const evento = await dadosDemo.criarEvento(IGREJA_DEMO.id, 'Culto de teste')
    const fim = new Date(dia.getTime() + 2 * 3600_000)
    await dadosDemo.criarItensEscala(IGREJA_DEMO.id, [
      { eventoId: evento.id, ministerioId: 'ministerio-louvor', vinculoId: 'vinculo-demo-diego', localId: 'local-templo', inicio: dia, fim },
      { eventoId: evento.id, ministerioId: 'ministerio-recepcao', vinculoId: 'pessoa-elisa', localId: 'local-templo', inicio: dia, fim },
    ])
    definirPerfilDemo('voluntario')
    const { itens } = await dadosDemo.listarMinhasEscalas(IGREJA_DEMO.id, 'vinculo-demo-diego', new Date(0))
    await dadosDemo.aceitarTermo(IGREJA_DEMO.id)
    await dadosDemo.fazerCheckin(itens[0].id, { lat: TEMPLO.lat + 0.018, lng: TEMPLO.lng, precisaoM: 10 })
  }

  it('administrador e líder veem a distância aproximada de quem ainda não chegou; consulta nunca', async () => {
    await prepararForaDoLocal()
    const diego = (r: { itens: { vinculoId: string; distanciaM: number | null }[] }) => r.itens.find((i) => i.vinculoId === 'vinculo-demo-diego')
    definirPerfilDemo('admin')
    expect(diego(await dadosDemo.listarPresenca(IGREJA_DEMO.id, de, ate))?.distanciaM).toBe(2000)
    definirPerfilDemo('lider')
    expect(diego(await dadosDemo.listarPresenca(IGREJA_DEMO.id, de, ate))?.distanciaM).toBe(2000)
    definirPerfilDemo('consulta')
    const daConsulta = await dadosDemo.listarPresenca(IGREJA_DEMO.id, de, ate)
    expect(daConsulta.itens).toHaveLength(2)
    expect(daConsulta.itens.every((i) => i.distanciaM === null)).toBe(true)
    expect(JSON.stringify(daConsulta)).not.toMatch(/-26\.|"lat"|"lng"|ponto/)
  })

  it('a distância aproximada só vale para os perfis que a regra da igreja lista', async () => {
    await prepararForaDoLocal()
    definirPerfilDemo('admin')
    await dadosDemo.salvarRegras(IGREJA_DEMO.id, { ...(await dadosDemo.lerRegras(IGREJA_DEMO.id)), localExatoPara: ['admin'] })
    expect((await dadosDemo.listarPresenca(IGREJA_DEMO.id, de, ate)).itens.some((i) => i.distanciaM !== null)).toBe(true)
    definirPerfilDemo('lider')
    expect((await dadosDemo.listarPresenca(IGREJA_DEMO.id, de, ate)).itens.every((i) => i.distanciaM === null)).toBe(true)
  })

  it('consulta, o voluntário e o administrador com a regra vazia recebem distância nula em todo registro', async () => {
    await prepararForaDoLocal()
    definirPerfilDemo('voluntario')
    const { itens: meus } = await dadosDemo.listarMinhasEscalas(IGREJA_DEMO.id, 'vinculo-demo-diego', new Date(0))
    await dadosDemo.fazerCheckin(meus[0].id, { ...TEMPLO, precisaoM: 10 })
    expect(registrosDoTeste().map((r) => [r.situacao, r.distanciaM])).toEqual([['fora_do_local', 2000], ['presente', null]])
    definirPerfilDemo('admin')
    await dadosDemo.salvarRegras(IGREJA_DEMO.id, { ...(await dadosDemo.lerRegras(IGREJA_DEMO.id)), localExatoPara: [] })
    for (const p of ['admin', 'consulta', 'lider'] as const) {
      definirPerfilDemo(p)
      expect((await dadosDemo.listarPresenca(IGREJA_DEMO.id, de, ate)).itens.every((i) => i.distanciaM === null)).toBe(true)
    }
    // o voluntário nunca recebe distância: nem na resposta do toque, nem nas próprias escalas
    definirPerfilDemo('voluntario')
    expect(JSON.stringify(await dadosDemo.listarMinhasEscalas(IGREJA_DEMO.id, 'vinculo-demo-diego', new Date(0)))).not.toMatch(/distancia/i)
  })

  it('líder só lê o próprio ministério; o período é [de, ate)', async () => {
    await prepararForaDoLocal()
    definirPerfilDemo('lider')
    expect((await dadosDemo.listarPresenca(IGREJA_DEMO.id, de, ate)).itens.map((i) => i.ministerioId)).toEqual(['ministerio-louvor'])
    definirPerfilDemo('admin')
    expect((await dadosDemo.listarPresenca(IGREJA_DEMO.id, de, dia)).itens).toHaveLength(0)
    expect((await dadosDemo.listarPresenca(IGREJA_DEMO.id, dia, ate)).itens).toHaveLength(2)
  })

  it('sem registros (participação) não traz horário nem distância', async () => {
    await prepararForaDoLocal()
    definirPerfilDemo('admin')
    const { itens } = await dadosDemo.listarPresenca(IGREJA_DEMO.id, de, ate, { registros: false })
    expect(itens.every((i) => i.distanciaM === null && i.entradaEm === null)).toBe(true)
  })

  it('a assinatura avisa quando uma chegada acontece e para depois de cancelada', async () => {
    let avisos = 0
    const cancelar = dadosDemo.assinarItens(IGREJA_DEMO.id, () => avisos++)
    await prepararForaDoLocal()
    expect(avisos).toBeGreaterThan(0)
    cancelar()
    const antes = avisos
    definirPerfilDemo('admin')
    await dadosDemo.criarEvento(IGREJA_DEMO.id, 'Outro')
    const { itens } = await dadosDemo.listarMinhasEscalas(IGREJA_DEMO.id, 'vinculo-demo-diego', new Date(0))
    definirPerfilDemo('voluntario')
    await dadosDemo.fazerCheckin(itens[0].id, { ...TEMPLO, precisaoM: 10 })
    expect(avisos).toBe(antes)
  })
})

describe('dadosDemo, líder escalado como voluntário em outro ministério', () => {
  const dia = new Date(Date.now() + 10 * 60_000)
  const de = new Date(dia.getTime() - 3600_000)
  const ate = new Date(dia.getTime() + 3 * 3600_000)

  it('o filtro por ministérios do líder tira o item da Recepção, mesmo ele podendo ler o próprio item', async () => {
    definirPerfilDemo('admin')
    const pessoas = await dadosDemo.listarPessoas(IGREJA_DEMO.id)
    const bruno = pessoas.find((p) => p.id === 'vinculo-demo-bruno')!
    await dadosDemo.atualizarPessoa(IGREJA_DEMO.id, bruno.id, { ...bruno, ministerioIds: [...bruno.ministerioIds, 'ministerio-recepcao'] })
    const evento = await dadosDemo.criarEvento(IGREJA_DEMO.id, 'Culto de teste')
    const fim = new Date(dia.getTime() + 2 * 3600_000)
    await dadosDemo.criarItensEscala(IGREJA_DEMO.id, [
      { eventoId: evento.id, ministerioId: 'ministerio-recepcao', vinculoId: 'vinculo-demo-bruno', localId: 'local-templo', inicio: dia, fim },
      { eventoId: evento.id, ministerioId: 'ministerio-louvor', vinculoId: 'vinculo-demo-diego', localId: 'local-templo', inicio: dia, fim },
    ])
    definirPerfilDemo('lider')
    // como o banco: sem filtro, o líder lê também o próprio item da Recepção
    expect((await dadosDemo.listarPresenca(IGREJA_DEMO.id, de, ate)).itens.map((i) => i.ministerioId).sort()).toEqual(['ministerio-louvor', 'ministerio-recepcao'])
    const filtrado = await dadosDemo.listarPresenca(IGREJA_DEMO.id, de, ate, { registros: true, ministerioIds: ['ministerio-louvor'] })
    expect(filtrado.itens.map((i) => i.ministerioId)).toEqual(['ministerio-louvor'])
    expect((await dadosDemo.listarPresenca(IGREJA_DEMO.id, de, ate, { registros: true, ministerioIds: [] })).itens).toEqual([])
    // Minhas escalas segue mostrando o item dele
    expect((await dadosDemo.listarMinhasEscalas(IGREJA_DEMO.id, 'vinculo-demo-bruno', new Date(0))).itens).toHaveLength(1)
  })
})

describe('dadosDemo, dono da plataforma', () => {
  const nova = { nome: 'Igreja Exemplo', cidade: 'Cidade Exemplo', fuso: 'America/Manaus', emailAdmin: 'admin@igrejaexemplo.com' }

  it('lista a igreja da demonstração e as criadas, e só o dono usa', async () => {
    definirPerfilDemo('dono')
    expect((await dadosDemo.listarIgrejas()).map((i) => i.nome)).toEqual(['Transforme'])
    const id = await dadosDemo.criarIgreja(nova)
    const lista = await dadosDemo.listarIgrejas()
    expect(lista.map((i) => i.nome)).toEqual(['Igreja Exemplo', 'Transforme'])
    expect(lista.find((i) => i.id === id)).toEqual({ id, nome: 'Igreja Exemplo', cidade: 'Cidade Exemplo', fuso: 'America/Manaus', ativa: true })
    for (const p of ['admin', 'lider', 'consulta', 'voluntario'] as const) {
      definirPerfilDemo(p)
      await expect(dadosDemo.listarIgrejas()).rejects.toThrow('Sem permissão')
      await expect(dadosDemo.criarIgreja(nova)).rejects.toThrow('Sem permissão')
      await expect(dadosDemo.lerNumerosGerais()).rejects.toThrow('Sem permissão')
    }
  })

  it('recusa nome em branco, fuso inválido e e-mail malformado, sem criar nada', async () => {
    definirPerfilDemo('dono')
    await expect(dadosDemo.criarIgreja({ ...nova, nome: ' ' })).rejects.toThrow('Informe o nome da igreja')
    await expect(dadosDemo.criarIgreja({ ...nova, fuso: 'Marte/Olimpo' })).rejects.toThrow('Fuso horário inválido')
    await expect(dadosDemo.criarIgreja({ ...nova, emailAdmin: 'sem-arroba' })).rejects.toThrow('Informe um e-mail válido para o administrador')
    expect(await dadosDemo.listarIgrejas()).toHaveLength(1)
  })

  it('números: só contagens, a igreja nova aparece com zeros', async () => {
    definirPerfilDemo('dono')
    const id = await dadosDemo.criarIgreja(nova)
    const numeros = await dadosDemo.lerNumerosGerais()
    expect(numeros.find((n) => n.igrejaId === id)).toEqual({ igrejaId: id, igreja: 'Igreja Exemplo', cidade: 'Cidade Exemplo', ativa: true, pessoas: 1, escalas30d: 0, checkins30d: 0 })
    for (const n of numeros) expect(Object.keys(n).sort()).toEqual(['ativa', 'checkins30d', 'cidade', 'escalas30d', 'igreja', 'igrejaId', 'pessoas'])
  })

  it('convidar administrador soma uma pessoa só quando o e-mail é novo', async () => {
    definirPerfilDemo('dono')
    const id = await dadosDemo.criarIgreja(nova)
    const pessoas = async () => (await dadosDemo.lerNumerosGerais()).find((n) => n.igrejaId === id)?.pessoas
    await dadosDemo.convidarAdmin(id, ' Outro@IgrejaExemplo.com ')
    expect(await pessoas()).toBe(2)
    await dadosDemo.convidarAdmin(id, 'outro@igrejaexemplo.com')
    expect(await pessoas()).toBe(2)
    await expect(dadosDemo.convidarAdmin(id, 'sem-arroba')).rejects.toThrow('Informe um e-mail válido para o administrador')
    await expect(dadosDemo.convidarAdmin('nao-existe', 'a@exemplo.com')).rejects.toThrow('Igreja não encontrada')
  })

  it('desativar e reativar; a igreja inativa deixa de dar acesso às pessoas', async () => {
    definirPerfilDemo('dono')
    await dadosDemo.definirIgrejaAtiva(IGREJA_DEMO.id, false)
    expect((await dadosDemo.listarIgrejas()).find((i) => i.id === IGREJA_DEMO.id)?.ativa).toBe(false)
    definirPerfilDemo('admin')
    expect(await dadosDemo.carregarSessao()).toEqual({ vinculos: [], dono: false })
    definirPerfilDemo('dono')
    await dadosDemo.definirIgrejaAtiva(IGREJA_DEMO.id, true)
    definirPerfilDemo('admin')
    expect((await dadosDemo.carregarSessao()).vinculos).toHaveLength(1)
    definirPerfilDemo('dono')
    await expect(dadosDemo.definirIgrejaAtiva('nao-existe', false)).rejects.toThrow('Igreja não encontrada')
  })

  it('o e-mail do dono nunca vira administrador, nem ao criar nem ao convidar', async () => {
    definirPerfilDemo('dono')
    const msg = 'O dono da plataforma não pode ser administrador de uma igreja'
    await expect(dadosDemo.criarIgreja({ ...nova, emailAdmin: ' Igor.Teles@Exemplo.com ' })).rejects.toThrow(msg)
    expect(await dadosDemo.listarIgrejas()).toHaveLength(1)
    const id = await dadosDemo.criarIgreja(nova)
    await expect(dadosDemo.convidarAdmin(id, 'igor.teles@exemplo.com')).rejects.toThrow(msg)
  })
})

describe('dadosDemo, estrutura ministerial', () => {
  const futuro = { inicio: new Date('2030-01-06T22:00:00Z'), fim: new Date('2030-01-07T00:00:00Z'), localId: 'local-templo' }

  it('começa com três níveis, unidades em árvore, funções e tipos de exemplo', async () => {
    const e = await dadosDemo.listarEstrutura(IGREJA_DEMO.id)
    expect(e.niveis.map((n) => n.nome)).toEqual(['Campus', 'Área', 'Departamento'])
    expect(e.unidades.length).toBeGreaterThanOrEqual(5)
    expect((await dadosDemo.listarFuncoes(IGREJA_DEMO.id)).some((f) => f.nome === 'Vocal')).toBe(true)
    expect((await dadosDemo.listarTipos(IGREJA_DEMO.id, 'evento')).length).toBeGreaterThan(0)
    expect((await dadosDemo.listarTipos(IGREJA_DEMO.id, 'escala')).length).toBeGreaterThan(0)
  })

  it('líder de unidade passa a gerir os ministérios abaixo dela, e não os do lado', async () => {
    definirPerfilDemo('lider')
    expect((await dadosDemo.carregarSessao()).vinculos[0].ministeriosLiderados).toEqual(['ministerio-louvor'])
    definirPerfilDemo('admin')
    await dadosDemo.adicionarLideranca(IGREJA_DEMO.id, 'unidade-culto', 'vinculo-demo-bruno')
    definirPerfilDemo('lider')
    expect([...(await dadosDemo.carregarSessao()).vinculos[0].ministeriosLiderados].sort()).toEqual(['ministerio-louvor', 'ministerio-midia'])
    await expect(dadosDemo.criarFuncao(IGREJA_DEMO.id, 'ministerio-midia', 'Iluminação')).resolves.toMatchObject({ nome: 'Iluminação' })
    await expect(dadosDemo.criarFuncao(IGREJA_DEMO.id, 'ministerio-recepcao', 'Estacionamento')).rejects.toThrow()
  })

  it('mover a unidade muda o escopo na hora; ciclo é recusado', async () => {
    await dadosDemo.adicionarLideranca(IGREJA_DEMO.id, 'unidade-culto', 'vinculo-demo-bruno')
    await expect(dadosDemo.atualizarUnidade('unidade-centro', { nome: 'Campus Centro', nivelId: 'nivel-campus', paiId: 'unidade-musica' })).rejects.toThrow('abaixo dela')
    await dadosDemo.atualizarUnidade('unidade-tecnica', { nome: 'Técnica', nivelId: 'nivel-departamento', paiId: 'unidade-acolhimento' })
    definirPerfilDemo('lider')
    expect((await dadosDemo.carregarSessao()).vinculos[0].ministeriosLiderados).toEqual(['ministerio-louvor'])
  })

  it('unidade com filhos ou ministérios não é apagada; vazia leva as lideranças junto', async () => {
    await expect(dadosDemo.excluirUnidade('unidade-culto')).rejects.toThrow('abaixo dela')
    await expect(dadosDemo.excluirUnidade('unidade-musica')).rejects.toThrow('abaixo dela')
    await dadosDemo.definirUnidadeDoMinisterio('ministerio-louvor', null)
    await dadosDemo.excluirUnidade('unidade-musica')
    expect((await dadosDemo.listarEstrutura(IGREJA_DEMO.id)).liderancas.some((l) => l.unidadeId === 'unidade-musica')).toBe(false)
  })

  it('só líder ou administrador ativo lidera unidade; só o administrador mexe na estrutura e nos tipos', async () => {
    await expect(dadosDemo.adicionarLideranca(IGREJA_DEMO.id, 'unidade-culto', 'vinculo-demo-diego')).rejects.toThrow('líder ou administrador')
    definirPerfilDemo('lider')
    await expect(dadosDemo.criarNivel(IGREJA_DEMO.id, { nome: 'Equipe', ordem: 4 })).rejects.toThrow()
    await expect(dadosDemo.criarTipo(IGREJA_DEMO.id, 'evento', 'Vigília')).rejects.toThrow()
    definirPerfilDemo('voluntario')
    expect((await dadosDemo.listarEstrutura(IGREJA_DEMO.id)).unidades).toEqual([])
  })

  it('a função do item é do mesmo ministério; o voluntário vê a função da própria escala', async () => {
    const ev = await dadosDemo.criarEvento(IGREJA_DEMO.id, 'Culto', 'tipo-evento-domingo')
    expect(ev.tipoEventoId).toBe('tipo-evento-domingo')
    const item = { ...futuro, eventoId: ev.id, ministerioId: 'ministerio-louvor', vinculoId: 'vinculo-demo-diego' }
    await expect(dadosDemo.criarItensEscala(IGREJA_DEMO.id, [{ ...item, funcaoId: 'funcao-porta' }])).rejects.toThrow('não é deste ministério')
    await dadosDemo.criarItensEscala(IGREJA_DEMO.id, [{ ...item, funcaoId: 'funcao-vocal', tipoEscalaId: 'tipo-escala-regular' }])
    await expect(dadosDemo.excluirFuncao('funcao-vocal')).rejects.toThrow('em escalas')
    await expect(dadosDemo.excluirTipo('evento', 'tipo-evento-domingo')).rejects.toThrow('em uso')
    definirPerfilDemo('voluntario')
    const minhas = await dadosDemo.listarMinhasEscalas(IGREJA_DEMO.id, 'vinculo-demo-diego', new Date('2029-01-01T00:00:00Z'))
    expect(minhas.itens[0].funcaoNome).toBe('Vocal')
    expect((await dadosDemo.listarFuncoes(IGREJA_DEMO.id)).map((f) => f.nome)).toEqual(['Vocal'])
  })

  it('nível: nome e ordem únicos; com unidades não é apagado', async () => {
    await expect(dadosDemo.criarNivel(IGREJA_DEMO.id, { nome: 'campus', ordem: 9 })).rejects.toThrow('nome')
    await expect(dadosDemo.criarNivel(IGREJA_DEMO.id, { nome: 'Equipe', ordem: 3 })).rejects.toThrow('ordem')
    await expect(dadosDemo.excluirNivel('nivel-area')).rejects.toThrow('unidades')
  })
})

describe('dadosDemo, correções da estrutura', () => {
  it('rebaixar ou desativar quem lidera unidade apaga a liderança, com registro; repromover não devolve', async () => {
    await dadosDemo.adicionarLideranca(IGREJA_DEMO.id, 'unidade-culto', 'vinculo-demo-bruno')
    const bruno = (await dadosDemo.listarPessoas(IGREJA_DEMO.id)).find((p) => p.id === 'vinculo-demo-bruno')!
    await dadosDemo.atualizarPessoa(IGREJA_DEMO.id, bruno.id, { ...bruno, perfil: 'voluntario' })
    expect((await dadosDemo.listarEstrutura(IGREJA_DEMO.id)).liderancas.some((l) => l.vinculoId === bruno.id)).toBe(false)
    expect((await dadosDemo.listarLog(IGREJA_DEMO.id)).some((l) => l.acao.startsWith('Líder de unidade removido') && l.alvo === 'Bruno Lima, Culto')).toBe(true)
    await dadosDemo.atualizarPessoa(IGREJA_DEMO.id, bruno.id, { ...bruno, perfil: 'lider' })
    expect((await dadosDemo.listarEstrutura(IGREJA_DEMO.id)).liderancas.some((l) => l.vinculoId === bruno.id)).toBe(false)
    await dadosDemo.adicionarLideranca(IGREJA_DEMO.id, 'unidade-culto', bruno.id)
    await dadosDemo.desativarPessoa(bruno.id)
    expect((await dadosDemo.listarEstrutura(IGREJA_DEMO.id)).liderancas.some((l) => l.vinculoId === bruno.id)).toBe(false)
  })

  it('o administrador põe e troca o tipo de um evento que já existe; os demais perfis não', async () => {
    const ev = await dadosDemo.criarEvento(IGREJA_DEMO.id, 'Culto antigo')
    await dadosDemo.definirTipoDoEvento(ev.id, 'tipo-evento-domingo')
    expect((await dadosDemo.listarEventos(IGREJA_DEMO.id)).find((e) => e.id === ev.id)?.tipoEventoId).toBe('tipo-evento-domingo')
    await dadosDemo.definirTipoDoEvento(ev.id, null)
    expect((await dadosDemo.listarEventos(IGREJA_DEMO.id)).find((e) => e.id === ev.id)?.tipoEventoId).toBeNull()
    await expect(dadosDemo.definirTipoDoEvento(ev.id, 'nao-existe')).rejects.toThrow('não existe')
    definirPerfilDemo('lider')
    await expect(dadosDemo.definirTipoDoEvento(ev.id, 'tipo-evento-domingo')).rejects.toThrow('Sem permissão')
  })

  it('alterar ou excluir o que não existe avisa sem permissão, como no Supabase', async () => {
    await expect(dadosDemo.excluirNivel('x')).rejects.toThrow('Sem permissão')
    await expect(dadosDemo.excluirUnidade('x')).rejects.toThrow('Sem permissão')
    await expect(dadosDemo.removerLideranca('x')).rejects.toThrow('Sem permissão')
    await expect(dadosDemo.excluirFuncao('x')).rejects.toThrow('Sem permissão')
    await expect(dadosDemo.excluirTipo('escala', 'x')).rejects.toThrow('Sem permissão')
    await expect(dadosDemo.renomearTipo('escala', 'x', 'Outro')).rejects.toThrow('Sem permissão')
  })
})

describe('dadosDemo, histórico inventado e totais mensais', () => {
  const longe = new Date(0)
  const amanha = new Date(Date.now() + 24 * 3600_000)

  it('o histórico termina antes de hoje, não tem coordenadas e só usa voluntários do histórico', async () => {
    definirPerfilDemo('admin')
    const { itens } = await dadosDemo.listarPresenca(IGREJA_DEMO.id, longe, amanha)
    const historico = itens.filter((i) => i.id.startsWith('hist-'))
    expect(historico.length).toBeGreaterThan(300)
    const hojeSp = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
    const diaSp = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(d)
    expect(historico.every((i) => diaSp(i.inicio) < hojeSp)).toBe(true)
    expect(historico.every((i) => i.vinculoId.startsWith('hist-'))).toBe(true)
    expect(new Set(historico.map((i) => i.entrada))).toEqual(new Set(['presente', 'atrasado', 'fora_do_local', 'sem_resposta']))
    expect(historico.some((i) => i.distanciaM !== null)).toBe(true)
  })

  it('totais: admin e consulta leem tudo, líder só o escopo, voluntário e dono nada; período e ministérios filtram', async () => {
    definirPerfilDemo('admin')
    const todos = await dadosDemo.listarTotaisMensais(IGREJA_DEMO.id, '2000-01-01', '2999-12-01')
    expect(todos.length).toBeGreaterThan(0)
    expect(JSON.stringify(todos)).not.toMatch(/vinculo|@|Helena|Íris/)
    definirPerfilDemo('consulta')
    expect(await dadosDemo.listarTotaisMensais(IGREJA_DEMO.id, '2000-01-01', '2999-12-01')).toHaveLength(todos.length)
    definirPerfilDemo('lider')
    const doLider = await dadosDemo.listarTotaisMensais(IGREJA_DEMO.id, '2000-01-01', '2999-12-01')
    expect(doLider.length).toBeGreaterThan(0)
    expect(doLider.every((t) => t.ministerioId === 'ministerio-louvor')).toBe(true)
    expect(await dadosDemo.listarTotaisMensais(IGREJA_DEMO.id, '2000-01-01', '2999-12-01', { ministerioIds: [] })).toHaveLength(0)
    for (const p of ['voluntario', 'dono'] as const) {
      definirPerfilDemo(p)
      expect(await dadosDemo.listarTotaisMensais(IGREJA_DEMO.id, '2000-01-01', '2999-12-01')).toHaveLength(0)
    }
    definirPerfilDemo('admin')
    const mes = todos[0].mes
    expect((await dadosDemo.listarTotaisMensais(IGREJA_DEMO.id, mes, mes)).every((t) => t.mes === mes)).toBe(true)
    expect(await dadosDemo.listarTotaisMensais(IGREJA_DEMO.id, '2000-01-01', '2000-02-01')).toHaveLength(0)
  })
})
