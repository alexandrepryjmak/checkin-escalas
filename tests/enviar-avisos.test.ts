import { describe, it, expect, beforeEach } from 'vitest'
import { selecionarAvisos, type ItemAviso } from '../src/shared/avisos'
import { REGRAS_PADRAO, type Regras } from '../src/shared/regras'
import { enviarAvisos, montarCarga, tituloAvisoChegada, tratarPedidoAvisos, type EnviarPush, type ResultadoPush } from '../src/servidor/avisos'
import { criarBancoAvisosMemoria, type BancoAvisosMemoria } from '../src/servidor/bancoAvisosMemoria'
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
function item(extra: Partial<ItemAviso> = {}): ItemAviso {
  return {
    id: 'item-1', igrejaId: IGREJA, inicio: h('19:00'), fim: h('21:00'),
    entrada: 'aguardando', saida: 'aguardando', avisoEntradaEm: null, avisoSaidaEm: null, ...extra,
  }
}
const regrasDe = (r: Partial<Regras> = {}) => new Map([[IGREJA, { ...REGRAS_PADRAO, ...r }]])
const sel = (agora: Date, itens: ItemAviso[], regras = regrasDe()) => selecionarAvisos(agora, itens, regras)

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
  it('quem já tem entrada registrada não recebe aviso de entrada', () => {
    for (const entrada of ['presente', 'atrasado', 'fora_do_local', 'sem_resposta'] as const) {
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

type Envio = { endpoint: string; carga: { titulo: string; corpo: string; url: string } }
function remetente(resultados: Record<string, ResultadoPush> = {}): { enviar: EnviarPush; envios: Envio[] } {
  const envios: Envio[] = []
  const enviar: EnviarPush = async (inscricao, carga) => {
    envios.push({ endpoint: inscricao.endpoint, carga: JSON.parse(carga) })
    return resultados[inscricao.endpoint] ?? { ok: true }
  }
  return { enviar, envios }
}

let banco: BancoAvisosMemoria
beforeEach(() => {
  banco = criarBancoAvisosMemoria()
  banco.candidatos.push({
    ...item(), id: 'item-diego', usuarioId: DIEGO, vinculoAtivo: true, igrejaAtiva: true,
    eventoNome: 'Culto de domingo', localNome: 'Templo', fuso: 'America/Sao_Paulo',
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
      carga: { titulo: 'Sua escala começa em 10 minutos', corpo: 'Culto de domingo em Templo, às 19:00. Toque ao chegar para avisar sua equipe.', url: '/?item=item-diego&acao=entrada' },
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
    expect(envios[0].carga).toEqual({ titulo: 'Sua escala terminou', corpo: 'Culto de domingo em Templo. Toque para avisar que está saindo.', url: '/?item=item-diego&acao=saida' })
    expect(banco.candidatos[0].avisoSaidaEm).toEqual(h('21:00'))
  })

  it('a notificação não leva coordenadas nem nomes de outras pessoas', () => {
    const c = { ...banco.candidatos[0], avisoMin: 10 }
    const texto = JSON.stringify(montarCarga(c, 'entrada', h('18:50')))
    expect(texto).not.toMatch(/lat|lng|-26\.|-48\./i)
    expect(Object.keys(montarCarga(c, 'entrada', h('18:50'))).sort()).toEqual(['corpo', 'titulo', 'url'])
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
    const enviar: EnviarPush = async (i) => {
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
