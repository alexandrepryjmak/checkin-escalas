import { describe, it, expect, vi, beforeEach } from 'vitest'
import { registrarCheckin, tratarPedido, type EntradaCheckin } from '../src/servidor/checkin'
import { criarBancoMemoria, type BancoMemoria } from '../src/servidor/bancoMemoria'
import { VERSAO_TERMO } from '../src/shared/termo'
import { agoraFixo } from './relogio'

// Domingo 06/12/2026, culto das 19h às 21h em America/Sao_Paulo (UTC-3). agoraFixo() = 19h00.
function h(hhmm: string): Date {
  const [hh, mm] = hhmm.split(':').map(Number)
  return new Date(Date.UTC(2026, 11, 6, hh + 3, mm))
}

const DIEGO = 'usuario-diego'
const ELISA = 'usuario-elisa'
const ITEM = 'item-diego'
const TEMPLO = { lat: -26.2433, lng: -48.6384 }
// cerca de 2 km ao norte (0,018 grau de latitude)
const LONGE = { lat: TEMPLO.lat + 0.018, lng: TEMPLO.lng }

let banco: BancoMemoria

beforeEach(() => {
  banco = criarBancoMemoria()
  banco.igrejas.set('igreja-a', { ativa: true })
  banco.vinculos.set('vinculo-diego', { usuarioId: DIEGO, ativo: true, igrejaId: 'igreja-a' })
  banco.vinculos.set('vinculo-elisa', { usuarioId: ELISA, ativo: true, igrejaId: 'igreja-a' })
  banco.locais.set('local-templo', { ...TEMPLO, raioM: 100 })
  banco.itens.set(ITEM, {
    id: ITEM, igrejaId: 'igreja-a', vinculoId: 'vinculo-diego', localId: 'local-templo',
    inicio: h('19:00'), fim: h('21:00'), entrada: 'aguardando', saida: 'aguardando',
  })
  banco.aceites.push({ usuarioId: DIEGO, igrejaId: 'igreja-a', versao: VERSAO_TERMO, revogadoEm: null })
})

const naIgreja = (precisaoM = 10) => ({ ...TEMPLO, precisaoM })
const entrada = (agora: Date, leitura: { lat: number; lng: number; precisaoM: number } = naIgreja(), extra: Partial<EntradaCheckin> = {}) =>
  registrarCheckin(banco, { usuarioId: DIEGO, itemId: ITEM, tipo: 'entrada', ...leitura, agora, ...extra })
const saida = (agora: Date, extra: Partial<EntradaCheckin> = {}) =>
  registrarCheckin(banco, { usuarioId: DIEGO, itemId: ITEM, tipo: 'saida', agora, ...extra })

describe('relógio dos testes', () => {
  it('agoraFixo é 19h00 do culto', () => {
    expect(agoraFixo()).toEqual(h('19:00'))
  })
})

describe('quem pode registrar', () => {
  it('item de outro voluntário devolve 403 item_de_outra_pessoa', async () => {
    const r = await registrarCheckin(banco, { usuarioId: ELISA, itemId: ITEM, tipo: 'entrada', ...naIgreja(), agora: agoraFixo() })
    expect(r).toEqual({ status: 403, corpo: { erro: 'item_de_outra_pessoa' } })
    expect(banco.registros).toHaveLength(0)
  })

  it('vínculo inativo devolve o mesmo 403, sem dizer o motivo', async () => {
    banco.vinculos.get('vinculo-diego')!.ativo = false
    expect(await entrada(agoraFixo())).toEqual({ status: 403, corpo: { erro: 'item_de_outra_pessoa' } })
  })

  it('igreja inativa devolve o mesmo 403', async () => {
    banco.igrejas.get('igreja-a')!.ativa = false
    expect(await entrada(agoraFixo())).toEqual({ status: 403, corpo: { erro: 'item_de_outra_pessoa' } })
  })

  it('item inexistente devolve 404', async () => {
    expect(await entrada(agoraFixo(), naIgreja(), { itemId: 'nao-existe' })).toEqual({ status: 404, corpo: { erro: 'item_inexistente' } })
  })

  it('sem aceite do termo devolve 403 sem_termo', async () => {
    banco.aceites.length = 0
    expect(await entrada(agoraFixo())).toEqual({ status: 403, corpo: { erro: 'sem_termo' } })
    expect(banco.registros).toHaveLength(0)
  })

  it('termo revogado devolve sem_termo', async () => {
    banco.aceites[0].revogadoEm = new Date('2026-12-01T12:00:00Z')
    expect(await entrada(agoraFixo())).toEqual({ status: 403, corpo: { erro: 'sem_termo' } })
  })

  it('termo aceito em versão antiga devolve sem_termo', async () => {
    banco.aceites[0].versao = '2020-01-v0'
    expect(await entrada(agoraFixo())).toEqual({ status: 403, corpo: { erro: 'sem_termo' } })
  })

  it('aceite de outra igreja não vale', async () => {
    banco.aceites[0].igrejaId = 'igreja-b'
    expect(await entrada(agoraFixo())).toEqual({ status: 403, corpo: { erro: 'sem_termo' } })
  })
})

describe('leitura inválida', () => {
  const casos: [string, Partial<EntradaCheckin>][] = [
    ['latitude 200', { lat: 200 }],
    ['latitude -91', { lat: -91 }],
    ['longitude 181', { lng: 181 }],
    ['longitude -180.5', { lng: -180.5 }],
    ['latitude infinita', { lat: Infinity }],
    ['longitude NaN', { lng: NaN }],
    ['precisão negativa', { precisaoM: -1 }],
    ['precisão infinita', { precisaoM: Infinity }],
    ['latitude ausente', { lat: undefined }],
    ['latitude em texto', { lat: '-26.24' as unknown as number }],
    ['tipo desconhecido', { tipo: 'pausa' as unknown as 'entrada' }],
    ['item vazio', { itemId: '' }],
    ['item que não é texto', { itemId: 42 as unknown as string }],
  ]
  for (const [nome, extra] of casos) {
    it(`${nome} devolve 400 leitura_invalida`, async () => {
      expect(await entrada(agoraFixo(), naIgreja(), extra)).toEqual({ status: 400, corpo: { erro: 'leitura_invalida' } })
      expect(banco.registros).toHaveLength(0)
    })
  }

  it('precisão enorme é aceita, limitada no cálculo, e nada da leitura é guardado', async () => {
    const r = await entrada(agoraFixo(), { ...LONGE, precisaoM: 5e9 })
    expect(r.status).toBe(200)
    expect(Object.keys(banco.registros[0]).sort()).toEqual(['distanciaM', 'em', 'itemId', 'situacao', 'tipo'])
    expect(banco.registros[0].distanciaM).toBe(2000)
  })
})

describe('entrada', () => {
  it('no raio grava só situação e hora, com distância nula, e a resposta não traz distância', async () => {
    const r = await entrada(h('18:41'), { lat: TEMPLO.lat + 0.0003, lng: TEMPLO.lng, precisaoM: 12.6 })
    expect(r).toEqual({ status: 200, corpo: { situacao: 'presente' } })
    expect(banco.registros).toEqual([
      { itemId: ITEM, tipo: 'entrada', situacao: 'presente', em: h('18:41'), distanciaM: null },
    ])
    expect(banco.itens.get(ITEM)!.entrada).toBe('presente')
  })

  it('depois da tolerância fica atrasado', async () => {
    expect(await entrada(h('19:16'))).toEqual({ status: 200, corpo: { situacao: 'atrasado' } })
  })

  it('a 2 km grava fora_do_local só com a distância arredondada aos 100 m, sem coordenadas', async () => {
    const r = await entrada(h('18:50'), { ...LONGE, precisaoM: 14.4 })
    expect(r).toEqual({ status: 200, corpo: { situacao: 'fora_do_local' } })
    expect(banco.registros).toEqual([{ itemId: ITEM, tipo: 'entrada', situacao: 'fora_do_local', em: h('18:50'), distanciaM: 2000 }])
    expect(JSON.stringify(banco.registros)).not.toMatch(/lat|lng|precisao|-26\.|-48\./)
    expect(banco.itens.get(ITEM)!.entrada).toBe('fora_do_local')
  })

  it('o banco em memória, como o real, recusa distância em chegada', async () => {
    await expect(banco.aplicarEntrada({ itemId: ITEM, situacao: 'presente', em: h('18:41'), distanciaM: 30 })).rejects.toThrow()
    expect(banco.registros).toHaveLength(0)
  })

  it('a leitura não vai para nenhum log', async () => {
    const espioes = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}))
    try {
      await entrada(h('18:50'), { ...LONGE, precisaoM: 14.4 })
      await entrada(h('18:55'))
      for (const e of espioes) expect(e).not.toHaveBeenCalled()
    } finally {
      for (const e of espioes) e.mockRestore()
    }
  })

  it('fora do local e depois no raio dentro da janela vira presente', async () => {
    await entrada(h('18:45'), { ...LONGE, precisaoM: 10 })
    const r = await entrada(h('18:55'))
    expect(r).toEqual({ status: 200, corpo: { situacao: 'presente' } })
    expect(banco.registros.map((x) => [x.situacao, x.distanciaM])).toEqual([['fora_do_local', 2000], ['presente', null]])
  })

  it('antes da janela devolve 409 fora_da_janela', async () => {
    expect(await entrada(h('18:29'))).toEqual({ status: 409, corpo: { erro: 'fora_da_janela' } })
  })

  it('depois da janela devolve 409 fora_da_janela', async () => {
    expect(await entrada(h('20:01'))).toEqual({ status: 409, corpo: { erro: 'fora_da_janela' } })
  })

  it('duas chamadas iguais em paralelo gravam um registro, e a outra devolve ja_registrado', async () => {
    const respostas = await Promise.all([entrada(h('18:41')), entrada(h('18:41'))])
    expect(respostas.map((r) => r.status).sort()).toEqual([200, 409])
    expect(respostas.find((r) => r.status === 409)!.corpo).toEqual({ erro: 'ja_registrado' })
    expect(banco.registros).toHaveLength(1)
  })

  it('presente às 18h41 e novo toque às 19h20 continua presente com ja_registrado', async () => {
    await entrada(h('18:41'))
    expect(await entrada(h('19:20'))).toEqual({ status: 409, corpo: { erro: 'ja_registrado' } })
    expect(banco.itens.get(ITEM)!.entrada).toBe('presente')
    expect(banco.registros).toHaveLength(1)
  })
})

describe('saída', () => {
  it('saída sem entrada devolve 409 sem_entrada', async () => {
    expect(await saida(h('20:00'))).toEqual({ status: 409, corpo: { erro: 'sem_entrada' } })
    expect(banco.registros).toHaveLength(0)
  })

  it('antes do fim fica encerrada_antes', async () => {
    await entrada(h('18:41'))
    expect(await saida(h('20:30'))).toEqual({ status: 200, corpo: { situacao: 'encerrada_antes' } })
    expect(banco.itens.get(ITEM)!.saida).toBe('encerrada_antes')
  })

  it('depois do fim fica confirmada, e a segunda saída devolve ja_registrado', async () => {
    await entrada(h('18:41'))
    expect(await saida(h('21:05'))).toEqual({ status: 200, corpo: { situacao: 'confirmada' } })
    expect(await saida(h('21:06'))).toEqual({ status: 409, corpo: { erro: 'ja_registrado' } })
    expect(banco.registros.filter((r) => r.tipo === 'saida')).toHaveLength(1)
  })

  it('ignora lat e lng enviados e não guarda nenhuma coordenada', async () => {
    await entrada(h('18:41'))
    const r = await saida(h('21:05'), { lat: 200, lng: LONGE.lng, precisaoM: 5 })
    expect(r).toEqual({ status: 200, corpo: { situacao: 'confirmada' } })
    expect(banco.registros[1]).toEqual({ itemId: ITEM, tipo: 'saida', situacao: 'confirmada', em: h('21:05'), distanciaM: null })
  })

  it('saída depois de revogar o termo funciona: Estou saindo não usa localização', async () => {
    await entrada(h('18:41'))
    banco.aceites[0].revogadoEm = h('19:30')
    expect(await saida(h('20:30'))).toEqual({ status: 200, corpo: { situacao: 'encerrada_antes' } })
    expect(banco.registros[1]).toEqual({ itemId: ITEM, tipo: 'saida', situacao: 'encerrada_antes', em: h('20:30'), distanciaM: null })
  })

  it('saída sem nunca ter aceitado o termo e sem entrada continua sem_entrada', async () => {
    banco.aceites.length = 0
    expect(await saida(h('20:30'))).toEqual({ status: 409, corpo: { erro: 'sem_entrada' } })
  })

  it('duas saídas em paralelo gravam um registro', async () => {
    await entrada(h('18:41'))
    const respostas = await Promise.all([saida(h('21:05')), saida(h('21:05'))])
    expect(respostas.map((r) => r.status).sort()).toEqual([200, 409])
    expect(banco.registros.filter((r) => r.tipo === 'saida')).toHaveLength(1)
  })
})

describe('tratarPedido (o que a função HTTP faz antes da regra)', () => {
  const pedido = (corpo: string, metodo = 'POST') =>
    new Request('http://localhost/.netlify/functions/checkin', { method: metodo, body: metodo === 'POST' ? corpo : undefined, headers: { Authorization: 'Bearer token-diego' } })
  const autenticar = async (req: Request) => {
    if (req.headers.get('Authorization') !== 'Bearer token-diego') throw new Error('nao_autenticado')
    return { usuarioId: DIEGO, email: 'diego.rocha@exemplo.com' }
  }
  const deps = () => ({ banco, autenticar, agora: () => h('18:41') })

  it('sem token válido devolve 401 nao_autenticado', async () => {
    const req = new Request('http://localhost/x', { method: 'POST', body: '{}' })
    const res = await tratarPedido(req, deps())
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ erro: 'nao_autenticado' })
  })

  it('corpo que não é JSON devolve 400 leitura_invalida', async () => {
    const res = await tratarPedido(pedido('{isso não é json'), deps())
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ erro: 'leitura_invalida' })
  })

  it('corpo JSON que não é objeto devolve 400', async () => {
    for (const corpo of ['null', '[]', '"texto"', '7']) {
      const res = await tratarPedido(pedido(corpo), deps())
      expect(res.status).toBe(400)
    }
  })

  it('ignora usuarioId mandado no corpo: vale o do token', async () => {
    const corpo = JSON.stringify({ itemId: ITEM, tipo: 'entrada', ...naIgreja(), usuarioId: ELISA })
    const res = await tratarPedido(pedido(corpo), deps())
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ situacao: 'presente' })
  })

  it('método diferente de POST devolve 405', async () => {
    const res = await tratarPedido(pedido('', 'GET'), deps())
    expect(res.status).toBe(405)
  })
})
