import { describe, it, expect, beforeEach } from 'vitest'
import { selecionarAvisos, type ItemAviso } from '../src/shared/avisos'
import { REGRAS_PADRAO, type Regras } from '../src/shared/regras'
import { enviarAvisos, montarCarga, tituloAvisoChegada, tratarPedidoAvisos, type EnviarPush, type ResultadoPush } from '../src/servidor/avisos'
import { criarBancoAvisosMemoria, type BancoAvisosMemoria, type CandidatoMemoria } from '../src/servidor/bancoAvisosMemoria'
import { agoraFixo } from './relogio'

// Domingo 06/12/2026 em America/Sao_Paulo (UTC-3). h('19:00') é o instante das 19h locais.
// Os mesmos cenários existem em supabase/tests/avisos.test.sql (avisos_a_enviar), na mesma ordem:
//  A. 18:50 entra na seleção de entrada do item das 19h; 18:49:59 não.
//  B. item com aviso_entrada_em preenchido não entra de novo.
//  C. a janela de entrada vai até o fechamento (20:00 entra, 20:00:01 não).
//  D. igreja com aviso de 20 min: 18:40 entra, 18:39:59 não.
//  E. saída: só no fim (21:00) e até 21:59:59, só para entrada presente ou atrasado, e só com aviso_saida_em nulo.
//  F. evento das 23:30 às 0:30: aviso de saída à 0:30 do dia seguinte.
//  G. vínculo inativo, vínculo sem usuário e igreja inativa não recebem aviso.
function h(hhmm: string, dia = 6): Date {
  const [hh, mm] = hhmm.split(':').map(Number)
  return new Date(Date.UTC(2026, 11, dia, hh + 3, mm))
}
const seg = (d: Date, s: number) => new Date(d.getTime() + s * 1000)

const IGREJA = 'igreja-a'
// Itens dos cenários A a I: aviso de escalado já enviado e criados em 01/01/2026 (como no teste do banco).
function item(extra: Partial<ItemAviso> = {}): ItemAviso {
  return {
    id: 'item-1', igrejaId: IGREJA, eventoId: 'evento-1', ministerioId: 'louvor', fuso: 'America/Sao_Paulo', comUsuario: true,
    inicio: h('19:00'), fim: h('21:00'),
    entrada: 'aguardando', saida: 'aguardando', avisoEntradaEm: null, avisoSaidaEm: null,
    avisoEscaladoEm: new Date('2026-01-01T00:00:00Z'), avisoVesperaEm: null, avisoReforcoEm: null,
    criadoEm: new Date('2026-01-01T00:00:00Z'), escalaAlteradaEm: null, ...extra,
  }
}
const regrasDe = (r: Partial<Regras> = {}) => new Map([[IGREJA, { ...REGRAS_PADRAO, ...r }]])
/** Só entrada e saída, os tipos dos cenários A a I (os da versão 2 estão em src/shared/avisos.test.ts). */
const sel = (agora: Date, itens: ItemAviso[], regras = regrasDe()) =>
  selecionarAvisos(agora, itens, regras)
    .filter((a) => a.tipo === 'entrada' || a.tipo === 'saida')
    .map(({ itemId, tipo }) => ({ itemId, tipo }))

describe('selecionarAvisos: entrada', () => {
  it('às 18h50 o item das 19h entra na seleção de entrada', () => {
    expect(sel(h('18:50'), [item()])).toEqual([{ itemId: 'item-1', tipo: 'entrada' }])
  })
  it('um segundo antes das 18h50 ainda não', () => {
    expect(sel(seg(h('18:50'), -1), [item()])).toEqual([])
  })
  it('item com aviso_entrada_em preenchido não entra de novo', () => {
    expect(sel(h('18:55'), [item({ avisoEntradaEm: h('18:50') })])).toEqual([])
  })
  it('rotina que pulou de 18h49 para 18h53 ainda envia o aviso das 18h50', () => {
    expect(sel(h('18:49'), [item()])).toEqual([])
    expect(sel(h('18:53'), [item()])).toEqual([{ itemId: 'item-1', tipo: 'entrada' }])
  })
  it('aviso de entrada não sai depois do fechamento da janela', () => {
    expect(sel(h('20:00'), [item()])).toEqual([{ itemId: 'item-1', tipo: 'entrada' }])
    expect(sel(seg(h('20:00'), 1), [item()])).toEqual([])
  })
  it('igreja com aviso de 20 min envia às 18h40', () => {
    const r = regrasDe({ avisoMin: 20 })
    expect(sel(seg(h('18:40'), -1), [item()], r)).toEqual([])
    expect(sel(h('18:40'), [item()], r)).toEqual([{ itemId: 'item-1', tipo: 'entrada' }])
  })
  it('igreja com fechamento de 90 min estende a janela do aviso', () => {
    const r = regrasDe({ fechaMin: 90 })
    expect(sel(h('20:30'), [item()], r)).toEqual([{ itemId: 'item-1', tipo: 'entrada' }])
    expect(sel(seg(h('20:30'), 1), [item()], r)).toEqual([])
  })
  it('sem regras gravadas usa o padrão (10 min de aviso, 60 de fechamento)', () => {
    expect(sel(h('18:50'), [item()], new Map())).toEqual([{ itemId: 'item-1', tipo: 'entrada' }])
    expect(sel(seg(h('18:50'), -1), [item()], new Map())).toEqual([])
  })
  it('quem já tem entrada registrada não recebe aviso de entrada (fora do local recebe: cenário M da versão 2)', () => {
    expect(sel(h('19:05'), [item({ entrada: 'fora_do_local' })])).toEqual([{ itemId: 'item-1', tipo: 'entrada' }])
    for (const entrada of ['presente', 'atrasado', 'sem_resposta'] as const) {
      expect(sel(h('19:05'), [item({ entrada })]).filter((a) => a.tipo === 'entrada')).toEqual([])
    }
  })
})

describe('selecionarAvisos: saída', () => {
  const presente = (extra: Partial<ItemAviso> = {}) => item({ entrada: 'presente', ...extra })
  it('só no fim: um segundo antes não, no fim sim', () => {
    expect(sel(seg(h('21:00'), -1), [presente()])).toEqual([])
    expect(sel(h('21:00'), [presente()])).toEqual([{ itemId: 'item-1', tipo: 'saida' }])
  })
  it('só para quem tem entrada presente ou atrasado', () => {
    expect(sel(h('21:00'), [item({ entrada: 'atrasado' })])).toEqual([{ itemId: 'item-1', tipo: 'saida' }])
    for (const entrada of ['aguardando', 'fora_do_local', 'sem_resposta'] as const) {
      expect(sel(h('21:00'), [item({ entrada })])).toEqual([])
    }
  })
  it('não sai com aviso_saida_em preenchido nem com a saída já registrada', () => {
    expect(sel(h('21:05'), [presente({ avisoSaidaEm: h('21:00') })])).toEqual([])
    expect(sel(h('21:05'), [presente({ saida: 'confirmada' })])).toEqual([])
    expect(sel(h('21:05'), [presente({ saida: 'encerrada_antes' })])).toEqual([])
  })
  it('vale até 59 min 59 s depois do fim; no fim mais 60 min a saída vira nao_confirmada e não há aviso', () => {
    expect(sel(seg(h('22:00'), -1), [presente()])).toEqual([{ itemId: 'item-1', tipo: 'saida' }])
    expect(sel(h('22:00'), [presente()])).toEqual([])
  })
  it('evento das 23h30 às 0h30 recebe o aviso de saída à 0h30 do dia seguinte', () => {
    const noite = presente({ inicio: h('23:30'), fim: h('00:30', 7) })
    expect(sel(seg(h('00:30', 7), -1), [noite])).toEqual([])
    expect(sel(h('00:30', 7), [noite])).toEqual([{ itemId: 'item-1', tipo: 'saida' }])
    expect(sel(h('01:29', 7), [noite])).toEqual([{ itemId: 'item-1', tipo: 'saida' }])
    expect(sel(h('01:30', 7), [noite])).toEqual([])
  })
  it('o aviso de saída não depende das regras da igreja', () => {
    expect(sel(h('21:00'), [presente()], regrasDe({ avisoMin: 30, abreMin: 60, fechaMin: 120 }))).toEqual([{ itemId: 'item-1', tipo: 'saida' }])
  })
})

// ---------- envio ----------
const DIEGO = 'usuario-diego'
const ELISA = 'usuario-elisa'
const assin = (n: string) => ({ endpoint: `https://push.exemplo.com/${n}`, chaves: { p256dh: `p-${n}`, auth: `a-${n}` } })

type Envio = { endpoint: string; carga: { titulo: string; corpo: string; url: string; tag: string }; ttl: number }
function remetente(resultados: Record<string, ResultadoPush> = {}): { enviar: EnviarPush; envios: Envio[] } {
  const envios: Envio[] = []
  const enviar: EnviarPush = async (inscricao, carga, opcoes) => {
    envios.push({ endpoint: inscricao.endpoint, carga: JSON.parse(carga), ttl: opcoes.ttl })
    return resultados[inscricao.endpoint] ?? { ok: true }
  }
  return { enviar, envios }
}

let banco: BancoAvisosMemoria
beforeEach(() => {
  banco = criarBancoAvisosMemoria()
  banco.candidatos.push({
    ...item(), id: 'item-diego', usuarioId: DIEGO, vinculoAtivo: true, igrejaAtiva: true,
    eventoNome: 'Culto de domingo', localNome: 'Templo', escalaAlterada: false,
  })
  banco.inscricoes.push({ usuarioId: DIEGO, ...assin('diego-celular') })
})

describe('enviarAvisos', () => {
  it('manda a notificação de entrada com texto e url exatos, na hora do fuso da igreja', async () => {
    const { enviar, envios } = remetente()
    const r = await enviarAvisos(banco, enviar, h('18:50'))
    expect(r).toEqual({ enviados: 1, falhas: 0, inscricoes_removidas: 0 })
    expect(envios).toEqual([{
      endpoint: 'https://push.exemplo.com/diego-celular',
      carga: { titulo: 'Sua escala começa em 10 minutos', corpo: 'Culto de domingo em Templo, às 19:00. Toque ao chegar para avisar sua equipe.', url: '/?item=item-diego&acao=entrada', tag: 'entrada:item-diego' },
      ttl: 900,
    }])
    expect(banco.candidatos[0].avisoEntradaEm).toEqual(h('18:50'))
  })

  it('a hora segue o fuso da igreja, não o do servidor', async () => {
    // 19h em Manaus (UTC-4) = 23h UTC
    banco.candidatos[0] = { ...banco.candidatos[0], fuso: 'America/Manaus', inicio: new Date('2026-12-06T23:00:00Z'), fim: new Date('2026-12-07T01:00:00Z') }
    const { enviar, envios } = remetente()
    await enviarAvisos(banco, enviar, new Date('2026-12-06T22:50:00Z'))
    expect(envios[0].carga.corpo).toBe('Culto de domingo em Templo, às 19:00. Toque ao chegar para avisar sua equipe.')
  })

  it('manda a notificação de saída com texto e url exatos', async () => {
    banco.candidatos[0].entrada = 'presente'
    const { enviar, envios } = remetente()
    const r = await enviarAvisos(banco, enviar, h('21:00'))
    expect(r.enviados).toBe(1)
    expect(envios[0].carga).toEqual({ titulo: 'Sua escala terminou', corpo: 'Culto de domingo em Templo. Toque para avisar que está saindo.', url: '/?item=item-diego&acao=saida', tag: 'saida:item-diego' })
    expect(envios[0].ttl).toBe(900)
    expect(banco.candidatos[0].avisoSaidaEm).toEqual(h('21:00'))
  })

  it('a notificação não leva coordenadas nem nomes de outras pessoas', () => {
    const c = { ...banco.candidatos[0], avisoMin: 10, comUsuario: true }
    const texto = JSON.stringify(montarCarga(c, 'entrada', h('18:50')))
    expect(texto).not.toMatch(/lat|lng|-26\.|-48\./i)
    expect(Object.keys(montarCarga(c, 'entrada', h('18:50'))).sort()).toEqual(['corpo', 'tag', 'titulo', 'url'])
  })

  it('o título diz quantos minutos faltam pela antecedência da igreja no momento do envio', async () => {
    banco.regras.set(IGREJA, { ...REGRAS_PADRAO, avisoMin: 20 })
    const { enviar, envios } = remetente()
    await enviarAvisos(banco, enviar, h('18:40'))
    expect(envios[0].carga.titulo).toBe('Sua escala começa em 20 minutos')
  })

  it('aviso que sai atrasado diz que a escala está começando', async () => {
    const { enviar, envios } = remetente()
    // a rotina chegou às 18h53, três minutos depois da hora do aviso
    await enviarAvisos(banco, enviar, h('18:53'))
    expect(envios[0].carga.titulo).toBe('Sua escala está começando')
    expect(envios[0].carga.corpo).toBe('Culto de domingo em Templo, às 19:00. Toque ao chegar para avisar sua equipe.')
  })

  it('título no singular com 1 minuto, e "está começando" com aviso no próprio início', () => {
    const c = banco.candidatos[0]
    expect(tituloAvisoChegada({ inicio: c.inicio, avisoMin: 1 }, h('18:59'))).toBe('Sua escala começa em 1 minuto')
    expect(tituloAvisoChegada({ inicio: c.inicio, avisoMin: 0 }, h('19:00'))).toBe('Sua escala está começando')
    expect(tituloAvisoChegada({ inicio: c.inicio, avisoMin: 10 }, seg(h('18:52'), 0))).toBe('Sua escala começa em 10 minutos')
    expect(tituloAvisoChegada({ inicio: c.inicio, avisoMin: 10 }, seg(h('18:52'), 1))).toBe('Sua escala está começando')
  })

  it('não avisa de novo na rotina seguinte', async () => {
    const { enviar, envios } = remetente()
    await enviarAvisos(banco, enviar, h('18:50'))
    await enviarAvisos(banco, enviar, h('18:51'))
    expect(envios).toHaveLength(1)
  })

  it('duas rotinas ao mesmo tempo mandam o aviso uma vez só', async () => {
    const { enviar, envios } = remetente()
    const [a, b] = await Promise.all([enviarAvisos(banco, enviar, h('18:50')), enviarAvisos(banco, enviar, h('18:50'))])
    expect(envios).toHaveLength(1)
    expect(a.enviados + b.enviados).toBe(1)
  })

  it('quem tem dois aparelhos recebe nos dois', async () => {
    banco.inscricoes.push({ usuarioId: DIEGO, ...assin('diego-tablet') })
    const { enviar, envios } = remetente()
    const r = await enviarAvisos(banco, enviar, h('18:50'))
    expect(r.enviados).toBe(2)
    expect(envios.map((e) => e.endpoint).sort()).toEqual(['https://push.exemplo.com/diego-celular', 'https://push.exemplo.com/diego-tablet'])
  })

  it('não manda para aparelho de outra pessoa', async () => {
    banco.inscricoes.push({ usuarioId: ELISA, ...assin('elisa-celular') })
    const { enviar, envios } = remetente()
    await enviarAvisos(banco, enviar, h('18:50'))
    expect(envios.map((e) => e.endpoint)).toEqual(['https://push.exemplo.com/diego-celular'])
  })

  it('resposta 404 ou 410 remove a inscrição e os demais avisos do lote saem', async () => {
    banco.candidatos.push({ ...banco.candidatos[0], id: 'item-elisa', usuarioId: ELISA })
    banco.inscricoes.push({ usuarioId: DIEGO, ...assin('diego-velho') }, { usuarioId: DIEGO, ...assin('diego-velho-2') }, { usuarioId: ELISA, ...assin('elisa-celular') })
    const { enviar, envios } = remetente({
      'https://push.exemplo.com/diego-velho': { ok: false, status: 404 },
      'https://push.exemplo.com/diego-velho-2': { ok: false, status: 410 },
    })
    const r = await enviarAvisos(banco, enviar, h('18:50'))
    expect(r).toEqual({ enviados: 2, falhas: 0, inscricoes_removidas: 2 })
    expect(banco.inscricoes.map((i) => i.endpoint).sort()).toEqual(['https://push.exemplo.com/diego-celular', 'https://push.exemplo.com/elisa-celular'])
    expect(envios.map((e) => e.endpoint)).toContain('https://push.exemplo.com/elisa-celular')
  })

  it('uma inscrição que falha por outro motivo conta como falha e não para as outras', async () => {
    banco.inscricoes.push({ usuarioId: DIEGO, ...assin('diego-ruim') }, { usuarioId: DIEGO, ...assin('diego-erro') })
    const enviar: EnviarPush = async (i, _carga, _opcoes) => {
      if (i.endpoint.endsWith('diego-ruim')) return { ok: false, status: 500 }
      if (i.endpoint.endsWith('diego-erro')) throw new Error('rede caiu')
      return { ok: true }
    }
    const r = await enviarAvisos(banco, enviar, h('18:50'))
    expect(r).toEqual({ enviados: 1, falhas: 2, inscricoes_removidas: 0 })
    expect(banco.inscricoes).toHaveLength(3)
  })

  it('quem não tem inscrição é pulado e o aviso fica reivindicado', async () => {
    banco.inscricoes.length = 0
    const { enviar, envios } = remetente()
    const r = await enviarAvisos(banco, enviar, h('18:50'))
    expect(r).toEqual({ enviados: 0, falhas: 0, inscricoes_removidas: 0 })
    expect(envios).toHaveLength(0)
    expect(banco.candidatos[0].avisoEntradaEm).not.toBeNull()
  })

  it('o aviso de entrada não sai depois do fechamento e o de saída exige presença', async () => {
    const { enviar, envios } = remetente()
    await enviarAvisos(banco, enviar, seg(h('20:00'), 1))
    await enviarAvisos(banco, enviar, h('21:00'))
    expect(envios).toHaveLength(0)
  })

  it('vínculo inativo, igreja inativa e vínculo sem usuário não recebem aviso', async () => {
    const { enviar, envios } = remetente()
    for (const mudanca of [{ vinculoAtivo: false }, { igrejaAtiva: false }, { usuarioId: null }]) {
      banco.candidatos[0] = { ...banco.candidatos[0], vinculoAtivo: true, igrejaAtiva: true, usuarioId: DIEGO, avisoEntradaEm: null, ...mudanca }
      const r = await enviarAvisos(banco, enviar, h('18:50'))
      expect(r).toEqual({ enviados: 0, falhas: 0, inscricoes_removidas: 0 })
      expect(banco.candidatos[0].avisoEntradaEm).toBeNull()
    }
    expect(envios).toHaveLength(0)
  })

  it('aviso devido com fechamento de 24 h, 20 h depois do início, ainda é enviado (a lista vem do banco, sem janela de busca)', async () => {
    banco.regras.set(IGREJA, { ...REGRAS_PADRAO, abreMin: 1440, fechaMin: 1440 })
    const { enviar, envios } = remetente()
    await enviarAvisos(banco, enviar, new Date(h('19:00').getTime() + 20 * 3600_000))
    expect(envios).toHaveLength(1)
  })

  it('usa as regras da igreja: aviso de 20 min sai às 18h40', async () => {
    banco.regras.set(IGREJA, { ...REGRAS_PADRAO, avisoMin: 20 })
    const { enviar, envios } = remetente()
    await enviarAvisos(banco, enviar, seg(h('18:40'), -1))
    expect(envios).toHaveLength(0)
    await enviarAvisos(banco, enviar, h('18:40'))
    expect(envios).toHaveLength(1)
  })

  it('o relógio fixo dos testes (19h00) cai na janela de entrada do culto das 19h', async () => {
    const { enviar, envios } = remetente()
    await enviarAvisos(banco, enviar, agoraFixo())
    expect(envios).toHaveLength(1)
  })
})

describe('enviarAvisos: avisos da versão 2', () => {
  // item novo do Diego para domingo 13/12, 19h; a rodada é no sábado 12/12 às 10h
  const sabado10h = new Date('2026-12-12T13:00:00Z')
  const novo = (id: string, inicio: Date, extra: Partial<CandidatoMemoria> = {}): CandidatoMemoria => ({
    ...banco.candidatos[0], id, eventoId: `ev-${id}`, inicio, fim: new Date(inicio.getTime() + 2 * 3600_000),
    avisoEscaladoEm: null, criadoEm: new Date('2026-12-12T12:00:00Z'), ...extra,
  })

  it('escalado: título, corpo com dia e hora no fuso da igreja, url do item e 12 h de validade', async () => {
    banco.candidatos[0] = novo('item-diego', h('19:00', 13))
    const { enviar, envios } = remetente()
    const r = await enviarAvisos(banco, enviar, sabado10h)
    expect(r.enviados).toBe(1)
    expect(envios[0].carga).toEqual({ titulo: 'Você foi escalado', corpo: 'Culto de domingo em Templo, 13/12 às 19:00.', url: '/?item=item-diego', tag: 'escalado:item-diego' })
    expect(envios[0].ttl).toBe(43_200)
    expect(banco.candidatos[0].avisoEscaladoEm).toEqual(sabado10h)
  })

  it('escalado com função: o corpo diz a função', async () => {
    banco.candidatos[0] = novo('item-diego', h('19:00', 13), { funcaoNome: 'Vocal' })
    const { enviar, envios } = remetente()
    await enviarAvisos(banco, enviar, sabado10h)
    expect(envios[0].carga.corpo).toBe('Culto de domingo em Templo, 13/12 às 19:00. Função: Vocal.')
  })

  it('vários itens da mesma pessoa com função continuam num aviso só, com a função da data mais próxima', async () => {
    banco.candidatos[0] = novo('item-2', h('19:00', 20), { funcaoNome: 'Guitarra' })
    banco.candidatos.push(novo('item-1', h('19:00', 13), { funcaoNome: 'Vocal' }))
    const { enviar, envios } = remetente()
    await enviarAvisos(banco, enviar, sabado10h)
    expect(envios).toHaveLength(1)
    expect(envios[0].carga).toMatchObject({ titulo: 'Você foi escalado em 2 datas', corpo: 'A mais próxima: Culto de domingo em Templo, 13/12 às 19:00. Função: Vocal.' })
  })

  it('escala alterada: "Sua escala mudou"', async () => {
    banco.candidatos[0] = novo('item-diego', h('19:00', 13), { escalaAlterada: true, escalaAlteradaEm: new Date('2026-12-12T12:30:00Z') })
    const { enviar, envios } = remetente()
    await enviarAvisos(banco, enviar, sabado10h)
    expect(envios[0].carga.titulo).toBe('Sua escala mudou')
  })

  it('vários itens novos da mesma pessoa viram um aviso só, com a data mais próxima, e todos ficam marcados', async () => {
    banco.candidatos[0] = novo('item-3', h('19:00', 27))
    banco.candidatos.push(novo('item-1', h('19:00', 13)), novo('item-2', h('19:00', 20)))
    banco.candidatos.push({ ...novo('item-elisa', h('19:00', 13)), usuarioId: ELISA })
    banco.inscricoes.push({ usuarioId: ELISA, ...assin('elisa-celular') })
    const { enviar, envios } = remetente()
    const r = await enviarAvisos(banco, enviar, sabado10h)
    expect(r.enviados).toBe(2)
    const doDiego = envios.filter((e) => e.endpoint.endsWith('diego-celular'))
    expect(doDiego).toHaveLength(1)
    expect(doDiego[0].carga).toEqual({
      titulo: 'Você foi escalado em 3 datas',
      corpo: 'A mais próxima: Culto de domingo em Templo, 13/12 às 19:00.',
      url: '/?item=item-1',
      tag: 'escalado:item-1',
    })
    expect(banco.candidatos.every((c) => c.avisoEscaladoEm !== null)).toBe(true)
    expect(envios.find((e) => e.endpoint.endsWith('elisa-celular'))?.carga.titulo).toBe('Você foi escalado')
  })

  it('véspera: texto e 12 h de validade', async () => {
    banco.candidatos[0] = { ...banco.candidatos[0], inicio: h('19:00', 13), fim: h('21:00', 13) }
    const { enviar, envios } = remetente()
    await enviarAvisos(banco, enviar, new Date('2026-12-12T21:00:00Z'))
    expect(envios.map((e) => e.carga)).toEqual([{ titulo: 'Sua escala é amanhã', corpo: 'Culto de domingo em Templo, às 19:00.', url: '/?item=item-diego', tag: 'vespera:item-diego' }])
    expect(envios[0].ttl).toBe(43_200)
    expect(banco.candidatos[0].avisoVesperaEm).not.toBeNull()
  })

  it('reforço: 5 min depois do aviso de entrada, com tag própria e 15 min de validade', async () => {
    banco.candidatos[0].avisoEntradaEm = h('18:50')
    const { enviar, envios } = remetente()
    await enviarAvisos(banco, enviar, h('19:00'))
    expect(envios.map((e) => e.carga)).toEqual([{
      titulo: 'Sua escala já começou',
      corpo: 'Culto de domingo em Templo. Se já chegou, toque em Cheguei para avisar sua equipe.',
      url: '/?item=item-diego&acao=entrada',
      tag: 'reforco:item-diego',
    }])
    expect(envios[0].ttl).toBe(900)
  })

  describe('resumo do líder', () => {
    const LIDER = 'usuario-lider'
    const ADMIN = 'usuario-admin'
    const pessoas = ['Ana', 'Bruno', 'Carla', 'Davi', 'Elisa', 'Fábio', 'Gina']
    beforeEach(() => {
      banco.candidatos.length = 0
      pessoas.forEach((nome, i) => {
        banco.candidatos.push({
          ...item(), id: `item-${i}`, usuarioId: i === 6 ? null : `u-${i}`, vinculoAtivo: true, igrejaAtiva: true,
          eventoNome: 'Culto de domingo', localNome: 'Templo', escalaAlterada: false, pessoaNome: nome,
          entrada: i === 0 ? 'presente' : 'aguardando', avisoEntradaEm: h('18:50'),
        })
      })
      banco.ministerios.set('louvor', 'Louvor')
      banco.lideres.push({ usuarioId: LIDER, ministerioId: 'louvor' })
      banco.admins.push({ usuarioId: ADMIN, igrejaId: IGREJA }, { usuarioId: LIDER, igrejaId: IGREJA })
      banco.inscricoes.length = 0
      banco.inscricoes.push({ usuarioId: LIDER, ...assin('lider') }, { usuarioId: ADMIN, ...assin('admin') })
    })

    it('vai uma vez ao líder e ao administrador, com até 5 nomes e "e mais K"', async () => {
      const { enviar, envios } = remetente()
      await enviarAvisos(banco, enviar, h('19:00'))
      const resumos = envios.filter((e) => e.carga.titulo === 'Quem já chegou')
      expect(resumos.map((e) => e.endpoint).sort()).toEqual(['https://push.exemplo.com/admin', 'https://push.exemplo.com/lider'])
      expect(resumos[0].carga.corpo).toBe('Culto de domingo, Louvor: 1 de 7 confirmaram a chegada. Sem confirmação: Bruno, Carla, Davi, Elisa, Fábio e mais 1')
      expect(resumos[0].carga.url).toBe('/painel')
      expect(resumos[0].ttl).toBe(900)
      const segunda = remetente()
      await enviarAvisos(banco, segunda.enviar, h('19:10'))
      expect(segunda.envios.filter((e) => e.carga.titulo === 'Quem já chegou')).toHaveLength(0)
    })

    it('com todos confirmados, não lista ninguém', async () => {
      banco.candidatos.forEach((c) => (c.entrada = 'presente'))
      const { enviar, envios } = remetente()
      await enviarAvisos(banco, enviar, h('19:05'))
      expect(envios.find((e) => e.carga.titulo === 'Quem já chegou')?.carga.corpo).toBe('Culto de domingo, Louvor: 7 de 7 confirmaram a chegada.')
    })

    it('vínculo inativo fica fora da conta', async () => {
      banco.candidatos[6].vinculoAtivo = false
      const { enviar, envios } = remetente()
      await enviarAvisos(banco, enviar, h('19:00'))
      expect(envios.find((e) => e.carga.titulo === 'Quem já chegou')?.carga.corpo).toBe('Culto de domingo, Louvor: 1 de 6 confirmaram a chegada. Sem confirmação: Bruno, Carla, Davi, Elisa, Fábio')
    })

    it('o texto não usa "falta" (vocabulário de chegada)', async () => {
      const { enviar, envios } = remetente()
      await enviarAvisos(banco, enviar, h('19:00'))
      expect(envios.find((e) => e.carga.titulo === 'Quem já chegou')?.carga.corpo).not.toMatch(/falta/i)
    })

    it('se nenhum envio deu certo, o resumo não fica marcado e sai na rodada seguinte', async () => {
      const falha = remetente({ 'https://push.exemplo.com/lider': { ok: false, status: 500 }, 'https://push.exemplo.com/admin': { ok: false, status: 500 } })
      await enviarAvisos(banco, falha.enviar, h('19:00'))
      expect(banco.resumosEnviados.size).toBe(0)
      const segunda = remetente()
      await enviarAvisos(banco, segunda.enviar, h('19:01'))
      expect(segunda.envios.filter((e) => e.carga.titulo === 'Quem já chegou')).toHaveLength(2)
      expect(banco.resumosEnviados.size).toBe(1)
    })

    it('basta um destinatário receber para o resumo ficar marcado', async () => {
      const { enviar } = remetente({ 'https://push.exemplo.com/admin': { ok: false, status: 500 } })
      await enviarAvisos(banco, enviar, h('19:00'))
      expect(banco.resumosEnviados.size).toBe(1)
    })

    it('sem destinatário com aviso ativo, o resumo fica marcado para não voltar a cada minuto', async () => {
      banco.inscricoes.length = 0
      const { enviar, envios } = remetente()
      await enviarAvisos(banco, enviar, h('19:00'))
      expect(envios).toHaveLength(0)
      expect(banco.resumosEnviados.size).toBe(1)
    })

    it('se os dados do resumo não carregam, nada fica marcado', async () => {
      banco.carregarResumo = async () => {
        throw new Error('rede caiu')
      }
      const { enviar } = remetente()
      const r = await enviarAvisos(banco, enviar, h('19:00'))
      expect(r.falhas).toBeGreaterThan(0)
      expect(banco.resumosEnviados.size).toBe(0)
    })
  })
})

describe('enviarAvisos: prioridade, paralelismo e orçamento de tempo', () => {
  // vésperas de amanhã (sábado 18h) para muitas pessoas e, no mesmo minuto, um aviso de entrada da hora
  const sabado18h = new Date('2026-12-12T21:00:00Z')
  function encher(vesperas: number) {
    banco.candidatos.length = 0
    banco.inscricoes.length = 0
    for (let i = 0; i < vesperas; i++) {
      banco.candidatos.push({ ...item(), id: `vespera-${String(i).padStart(3, '0')}`, eventoId: `ev-${i}`, usuarioId: `u-${i}`, vinculoAtivo: true, igrejaAtiva: true,
        eventoNome: 'Culto de domingo', localNome: 'Templo', escalaAlterada: false, inicio: h('19:00', 13), fim: h('21:00', 13) })
      banco.inscricoes.push({ usuarioId: `u-${i}`, ...assin(`aparelho-${i}`) })
    }
    // culto de sábado às 18h10: aviso de entrada às 18h00
    banco.candidatos.push({ ...item(), id: 'zz-entrada', eventoId: 'ev-sabado', usuarioId: DIEGO, vinculoAtivo: true, igrejaAtiva: true,
      eventoNome: 'Culto de jovens', localNome: 'Templo', escalaAlterada: false, inicio: new Date('2026-12-12T21:10:00Z'), fim: new Date('2026-12-12T23:00:00Z') })
    banco.inscricoes.push({ usuarioId: DIEGO, ...assin('diego-celular') })
  }

  it('os avisos da hora saem antes da véspera', async () => {
    encher(30)
    const { enviar, envios } = remetente()
    await enviarAvisos(banco, enviar, sabado18h, { paralelos: 1 })
    expect(envios).toHaveLength(31)
    expect(envios[0].carga.tag).toBe('entrada:zz-entrada')
  })

  it('no máximo 5 envios ao mesmo tempo', async () => {
    encher(30)
    let emVoo = 0
    let maximo = 0
    const enviar: EnviarPush = async () => {
      emVoo++
      maximo = Math.max(maximo, emVoo)
      await new Promise((r) => setTimeout(r, 2))
      emVoo--
      return { ok: true }
    }
    const r = await enviarAvisos(banco, enviar, sabado18h)
    expect(r.enviados).toBe(31)
    expect(maximo).toBeLessThanOrEqual(5)
    expect(maximo).toBeGreaterThan(1)
  })

  it('esgotado o orçamento de tempo, o resto fica para o próximo tique sem marca, e o que tem marca foi enviado', async () => {
    encher(30)
    let relogio = 0
    const reivindicar = banco.reivindicar
    banco.reivindicar = async (...a) => {
      relogio += 1000 // cada aviso "custa" 1 s
      return reivindicar(...a)
    }
    const { enviar, envios } = remetente()
    await enviarAvisos(banco, enviar, sabado18h, { paralelos: 1, orcamentoMs: 7000, relogio: () => relogio })
    expect(envios.length).toBeGreaterThan(0)
    expect(envios.length).toBeLessThan(31)
    expect(envios[0].carga.tag).toBe('entrada:zz-entrada')
    const marcados = banco.candidatos.filter((c) => c.avisoVesperaEm !== null || c.avisoEntradaEm !== null).map((c) => c.id).sort()
    const enviados = envios.map((e) => e.carga.tag.split(':')[1]).sort()
    expect(marcados).toEqual(enviados)
    // a rodada seguinte continua de onde parou
    relogio = 0
    const segunda = remetente()
    await enviarAvisos(banco, segunda.enviar, new Date(sabado18h.getTime() + 60_000))
    expect(envios.length + segunda.envios.length).toBe(31)
  })

  it('escalados de uma pessoa são reivindicados e enviados juntos: interrompido antes, nenhum fica marcado', async () => {
    banco.candidatos.length = 0
    const sabado10h = new Date('2026-12-12T13:00:00Z')
    for (const pessoa of ['a', 'b', 'c']) {
      for (let semana = 0; semana < 12; semana++) {
        banco.candidatos.push({ ...item(), id: `${pessoa}-${semana}`, eventoId: `ev-${pessoa}-${semana}`, usuarioId: `u-${pessoa}`, vinculoAtivo: true, igrejaAtiva: true,
          eventoNome: 'Culto de domingo', localNome: 'Templo', escalaAlterada: false, avisoEscaladoEm: null, criadoEm: new Date('2026-12-12T12:00:00Z'),
          inicio: h('19:00', 13 + 7 * semana), fim: h('21:00', 13 + 7 * semana) })
      }
      banco.inscricoes.push({ usuarioId: `u-${pessoa}`, ...assin(`aparelho-${pessoa}`) })
    }
    let relogio = 0
    const varios = banco.reivindicarVarios
    banco.reivindicarVarios = async (...a) => {
      relogio += 4000
      return varios(...a)
    }
    const { enviar, envios } = remetente()
    await enviarAvisos(banco, enviar, sabado10h, { paralelos: 1, orcamentoMs: 7000, relogio: () => relogio })
    expect(envios).toHaveLength(2)
    expect(envios.every((e) => e.carga.titulo === 'Você foi escalado em 12 datas')).toBe(true)
    const pessoasMarcadas = new Set(banco.candidatos.filter((c) => c.avisoEscaladoEm !== null).map((c) => c.usuarioId))
    expect(pessoasMarcadas.size).toBe(2)
    for (const p of pessoasMarcadas) expect(banco.candidatos.filter((c) => c.usuarioId === p).every((c) => c.avisoEscaladoEm !== null)).toBe(true)
    expect(banco.candidatos.filter((c) => c.avisoEscaladoEm === null)).toHaveLength(12)
  })
})

describe('enviarAvisos: teto de avisos por rodada, ordenado antes de carregar os detalhes', () => {
  const sabado18h = new Date('2026-12-12T21:00:00Z')
  const sabado10h = new Date('2026-12-12T13:00:00Z')
  const candidato = (id: string, usuarioId: string, extra: Partial<CandidatoMemoria> = {}): CandidatoMemoria => ({
    ...item(), id, eventoId: `ev-${id}`, usuarioId, vinculoAtivo: true, igrejaAtiva: true,
    eventoNome: 'Culto de domingo', localNome: 'Templo', escalaAlterada: false, inicio: h('19:00', 13), fim: h('21:00', 13), ...extra,
  })
  const escalado = (id: string, usuarioId: string, semana: number) =>
    candidato(id, usuarioId, { avisoEscaladoEm: null, criadoEm: new Date('2026-12-12T12:00:00Z'), inicio: h('19:00', 13 + 7 * semana), fim: h('21:00', 13 + 7 * semana) })
  /** Conta quantos ids carregarDetalhes recebeu em cada chamada. */
  function espiarDetalhes() {
    const pedidos: number[] = []
    const original = banco.carregarDetalhes
    banco.carregarDetalhes = async (ids) => {
      pedidos.push(ids.length)
      return original(ids)
    }
    return pedidos
  }

  it('2000 vésperas e 1 aviso de entrada: a entrada sai na primeira rodada e só 300 detalhes são carregados', async () => {
    banco.candidatos.length = 0
    banco.inscricoes.length = 0
    for (let i = 0; i < 2000; i++) banco.candidatos.push(candidato(`vespera-${String(i).padStart(4, '0')}`, `u-${i}`))
    banco.candidatos.push(candidato('zz-entrada', DIEGO, { eventoNome: 'Culto de jovens', inicio: new Date('2026-12-12T21:10:00Z'), fim: new Date('2026-12-12T23:00:00Z') }))
    banco.inscricoes.push({ usuarioId: DIEGO, ...assin('diego-celular') })
    const pedidos = espiarDetalhes()
    const { enviar, envios } = remetente()
    await enviarAvisos(banco, enviar, sabado18h)
    expect(envios.map((e) => e.carga.tag)).toEqual(['entrada:zz-entrada'])
    expect(pedidos).toEqual([300])
    expect(banco.candidatos.filter((c) => c.avisoVesperaEm !== null)).toHaveLength(299)
    // as que ficaram de fora não têm marca e saem nos tiques seguintes
    await enviarAvisos(banco, enviar, new Date(sabado18h.getTime() + 60_000))
    expect(banco.candidatos.filter((c) => c.avisoVesperaEm !== null)).toHaveLength(599)
  })

  it('o corte não separa os escalados de uma pessoa: se não cabem, ficam todos para o próximo tique', async () => {
    banco.candidatos.length = 0
    banco.inscricoes.length = 0
    // 298 vésperas (sábado 18h) e, no mesmo minuto, 5 escalados novos da Ana: 303 avisos
    for (let i = 0; i < 298; i++) banco.candidatos.push(candidato(`vespera-${String(i).padStart(3, '0')}`, `u-${i}`))
    for (let s = 0; s < 5; s++) banco.candidatos.push(escalado(`ana-${s}`, 'u-ana', s + 1))
    banco.inscricoes.push({ usuarioId: 'u-ana', ...assin('ana') })
    const { enviar, envios } = remetente()
    await enviarAvisos(banco, enviar, sabado18h)
    expect(banco.candidatos.filter((c) => c.avisoVesperaEm !== null)).toHaveLength(298)
    expect(banco.candidatos.filter((c) => c.usuarioId === 'u-ana' && c.avisoEscaladoEm !== null)).toHaveLength(0)
    expect(envios.filter((e) => e.endpoint.endsWith('/ana'))).toHaveLength(0)
    await enviarAvisos(banco, enviar, new Date(sabado18h.getTime() + 60_000))
    expect(banco.candidatos.filter((c) => c.usuarioId === 'u-ana' && c.avisoEscaladoEm !== null)).toHaveLength(5)
    expect(envios.filter((e) => e.endpoint.endsWith('/ana')).map((e) => e.carga.titulo)).toEqual(['Você foi escalado em 5 datas'])
  })

  it('uma pessoa com mais escalados que o teto entra inteira quando é a primeira da rodada', async () => {
    banco.candidatos.length = 0
    banco.inscricoes.length = 0
    for (let s = 0; s < 320; s++) banco.candidatos.push(escalado(`bia-${String(s).padStart(3, '0')}`, 'u-bia', 1 + (s % 12)))
    banco.inscricoes.push({ usuarioId: 'u-bia', ...assin('bia') })
    const { enviar, envios } = remetente()
    await enviarAvisos(banco, enviar, sabado10h)
    expect(banco.candidatos.every((c) => c.avisoEscaladoEm !== null)).toBe(true)
    expect(envios.map((e) => e.carga.titulo)).toEqual(['Você foi escalado em 320 datas'])
  })

  it('sem lugar sobrando para escalados, nem consulta de quem é cada um', async () => {
    banco.candidatos.length = 0
    for (let i = 0; i < 300; i++) banco.candidatos.push(candidato(`vespera-${String(i).padStart(3, '0')}`, `u-${i}`))
    banco.candidatos.push(escalado('ana-0', 'u-ana', 1))
    let consultas = 0
    const original = banco.usuariosDosItens
    banco.usuariosDosItens = async (ids) => {
      consultas++
      return original(ids)
    }
    const { enviar } = remetente()
    await enviarAvisos(banco, enviar, sabado18h)
    expect(consultas).toBe(0)
    expect(banco.candidatos.find((c) => c.id === 'ana-0')?.avisoEscaladoEm).toBeNull()
  })
})

describe('tratarPedidoAvisos', () => {
  const pedido = (cabecalhos: Record<string, string> = {}, metodo = 'POST') =>
    new Request('https://exemplo.netlify.app/.netlify/functions/enviar-avisos', { method: metodo, headers: cabecalhos })
  const deps = (segredo: string | undefined) => {
    const { enviar, envios } = remetente()
    return { envios, d: { banco, enviar, agora: () => h('18:50'), segredo } }
  }

  it('sem o cabeçalho devolve 401 e não envia nada', async () => {
    const { d, envios } = deps('segredo-certo')
    const r = await tratarPedidoAvisos(pedido(), d)
    expect(r.status).toBe(401)
    expect(envios).toHaveLength(0)
  })

  it('segredo errado devolve 401', async () => {
    const { d, envios } = deps('segredo-certo')
    const r = await tratarPedidoAvisos(pedido({ 'x-avisos-segredo': 'segredo-errado' }), d)
    expect(r.status).toBe(401)
    expect(envios).toHaveLength(0)
  })

  it('segredo de tamanho diferente também devolve 401', async () => {
    const { d } = deps('segredo-certo')
    expect((await tratarPedidoAvisos(pedido({ 'x-avisos-segredo': 'x' }), d)).status).toBe(401)
  })

  it('variável AVISOS_SEGREDO ausente recusa até um cabeçalho vazio', async () => {
    const { d } = deps(undefined)
    expect((await tratarPedidoAvisos(pedido({ 'x-avisos-segredo': '' }), d)).status).toBe(401)
    expect((await tratarPedidoAvisos(pedido({ 'x-avisos-segredo': 'qualquer' }), d)).status).toBe(401)
  })

  it('segredo certo devolve 200 com só as três contagens', async () => {
    const { d, envios } = deps('segredo-certo')
    const r = await tratarPedidoAvisos(pedido({ 'x-avisos-segredo': 'segredo-certo' }), d)
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ enviados: 1, falhas: 0, inscricoes_removidas: 0 })
    expect(envios).toHaveLength(1)
  })

  it('só aceita POST', async () => {
    const { d } = deps('segredo-certo')
    expect((await tratarPedidoAvisos(pedido({ 'x-avisos-segredo': 'segredo-certo' }, 'GET'), d)).status).toBe(405)
  })
})
