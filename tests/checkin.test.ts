import { describe, it, expect } from 'vitest'
import { avaliarEntrada, avaliarSaida } from '../src/shared/checkin'
import { janela } from '../src/shared/janela'
import { REGRAS_PADRAO } from '../src/shared/regras'
import { agoraFixo } from './relogio'
import type { SituacaoEntrada } from '../src/shared/tipos'

function h(hhmm: string, diaSeguinte = false): Date {
  const [hh, mm] = hhmm.split(':').map(Number)
  return new Date(Date.UTC(2026, 11, 6, hh + 3, mm) + (diaSeguinte ? 24 * 3600_000 : 0))
}

const local = { lat: -26.2433, lng: -48.6384, raioM: 100 }
const noLocal = { ...local, precisaoM: 10 }
// cerca de 2 km ao norte (0,018 grau de latitude)
const longe = { lat: local.lat + 0.018, lng: local.lng, precisaoM: 10 }

function entrada(agora: Date, leitura: { lat: number; lng: number; precisaoM: number }, atual: SituacaoEntrada = 'aguardando', inicio = h('19:00'), fim = h('21:00'), raioM = local.raioM) {
  return avaliarEntrada({ agora, inicio, fim, regras: REGRAS_PADRAO, local: { ...local, raioM }, leitura, atual })
}

describe('relógio fixo', () => {
  it('coincide com 19h00 locais', () => {
    expect(agoraFixo()).toEqual(h('19:00'))
  })
})

describe('avaliarEntrada', () => {
  it('recusa antes da janela abrir', () => {
    expect(entrada(h('18:29'), noLocal)).toEqual({ erro: 'fora_da_janela' })
  })

  it('marca presente dentro do raio antes do início', () => {
    const r = entrada(h('18:41'), noLocal)
    expect(r).toEqual({ situacao: 'presente', distanciaM: null })
  })

  it('marca atrasado depois da tolerância', () => {
    expect(entrada(h('19:16'), noLocal)).toMatchObject({ situacao: 'atrasado' })
  })

  it('marca presente exatamente no limite de atraso', () => {
    expect(entrada(h('19:15'), noLocal)).toMatchObject({ situacao: 'presente' })
  })

  it('aceita nos instantes exatos de abertura e fechamento', () => {
    expect(entrada(h('18:30'), noLocal)).toMatchObject({ situacao: 'presente' })
    expect(entrada(h('20:00'), noLocal)).toMatchObject({ situacao: 'atrasado' })
  })

  it('marca fora do local a 2 km com a distância arredondada aos 100 m e nada mais', () => {
    const r = entrada(h('18:55'), longe)
    expect(r).toEqual({ situacao: 'fora_do_local', distanciaM: 2000 })
  })

  it('logo fora do raio a distância guardada é no mínimo 100 m', () => {
    // cerca de 120 m do centro, raio de 60 m e leitura precisa: fora do raio
    const r = entrada(h('18:55'), { lat: local.lat, lng: local.lng + 0.0012, precisaoM: 5 }, 'aguardando', h('19:00'), h('21:00'), 60)
    expect(r).toEqual({ situacao: 'fora_do_local', distanciaM: 100 })
  })

  it('permite nova tentativa no raio depois de fora do local', () => {
    expect(entrada(h('19:05'), noLocal, 'fora_do_local')).toEqual({ situacao: 'presente', distanciaM: null })
  })

  it('devolve já registrado quando já está presente ou atrasado', () => {
    expect(entrada(h('19:05'), noLocal, 'presente')).toEqual({ erro: 'ja_registrado' })
    expect(entrada(h('19:05'), noLocal, 'atrasado')).toEqual({ erro: 'ja_registrado' })
  })

  it('devolve fora da janela quando a situação é sem resposta', () => {
    expect(entrada(h('19:05'), noLocal, 'sem_resposta')).toEqual({ erro: 'fora_da_janela' })
  })

  it('recusa depois do fechamento', () => {
    expect(entrada(h('20:01'), noLocal)).toEqual({ erro: 'fora_da_janela' })
  })

  it('aceita leitura de precisão ruim a favor do voluntário', () => {
    const leitura = { lat: local.lat, lng: local.lng + 0.001256, precisaoM: 50 } // cerca de 125 m
    const r = entrada(h('18:45'), leitura)
    // a 125 m, com o raio de 100 m e a imprecisão descontada, chegou; de quem chegou nenhuma distância sai daqui
    expect(r).toEqual({ situacao: 'presente', distanciaM: null })
  })

  it('funciona em janela que cruza a meia-noite', () => {
    const inicio = h('23:30')
    const fim = h('01:30', true)
    const j = janela(inicio, fim, REGRAS_PADRAO)
    expect(j.fecha).toEqual(h('00:30', true))
    expect(entrada(h('00:20', true), noLocal, 'aguardando', inicio, fim)).toMatchObject({ situacao: 'atrasado' })
    expect(entrada(h('00:31', true), noLocal, 'aguardando', inicio, fim)).toEqual({ erro: 'fora_da_janela' })
    expect(j.avisoSaida).toEqual(fim)
  })
})

describe('avaliarSaida', () => {
  const fim = h('21:00')

  it('exige entrada registrada', () => {
    expect(avaliarSaida({ agora: h('21:02'), fim, entrada: 'aguardando', atual: 'aguardando' })).toEqual({ erro: 'sem_entrada' })
    expect(avaliarSaida({ agora: h('21:02'), fim, entrada: 'fora_do_local', atual: 'aguardando' })).toEqual({ erro: 'sem_entrada' })
  })

  it('encerra antes quando sai antes do fim', () => {
    expect(avaliarSaida({ agora: h('20:30'), fim, entrada: 'presente', atual: 'aguardando' })).toEqual({ situacao: 'encerrada_antes' })
  })

  it('confirma a partir do fim, inclusive para atrasado', () => {
    expect(avaliarSaida({ agora: h('21:02'), fim, entrada: 'presente', atual: 'aguardando' })).toEqual({ situacao: 'confirmada' })
    expect(avaliarSaida({ agora: h('21:00'), fim, entrada: 'atrasado', atual: 'aguardando' })).toEqual({ situacao: 'confirmada' })
  })

  it('devolve já registrado quando a saída já existe', () => {
    expect(avaliarSaida({ agora: h('21:05'), fim, entrada: 'presente', atual: 'confirmada' })).toEqual({ erro: 'ja_registrado' })
  })
})
