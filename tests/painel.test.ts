import { describe, it, expect } from 'vitest'
import { diasNoPeriodo, hojeNoFuso, limitesDoPeriodo, MSG_PERIODO_INVERTIDO, MSG_PERIODO_INVALIDO, MSG_PERIODO_LONGO, ROTULO_ENTRADA_PAINEL, ROTULO_SAIDA_PAINEL, rotuloDistancia, validarPeriodo } from '../src/shared/painel'

const FUSO = 'America/Sao_Paulo'

describe('validarPeriodo', () => {
  it('aceita de um dia até 366 dias', () => {
    expect(validarPeriodo('2026-12-05', '2026-12-05')).toBeNull()
    expect(validarPeriodo('2026-01-01', '2026-12-31')).toBeNull()
    expect(validarPeriodo('2026-01-01', '2027-01-01')).toBeNull() // 366 dias
  })
  it('recusa mais de 366 dias, datas invertidas e datas vazias ou impossíveis', () => {
    expect(validarPeriodo('2026-01-01', '2027-01-02')).toBe(MSG_PERIODO_LONGO)
    expect(validarPeriodo('2026-12-05', '2026-12-04')).toBe(MSG_PERIODO_INVERTIDO)
    expect(validarPeriodo('', '2026-12-04')).toBe(MSG_PERIODO_INVALIDO)
    expect(validarPeriodo('2026-02-30', '2026-03-04')).toBe(MSG_PERIODO_INVALIDO)
  })
  it('conta os dias corridos das duas pontas', () => {
    expect(diasNoPeriodo('2026-12-01', '2026-12-30')).toBe(30)
  })
})

describe('limitesDoPeriodo e hojeNoFuso', () => {
  it('vai da meia-noite local do primeiro dia à meia-noite local depois do último', () => {
    const { de, ate } = limitesDoPeriodo('2026-12-05', '2026-12-06', FUSO)
    expect(de.toISOString()).toBe('2026-12-05T03:00:00.000Z')
    expect(ate.toISOString()).toBe('2026-12-07T03:00:00.000Z')
  })
  it('hoje vale o dia do fuso da igreja, não o do UTC', () => {
    expect(hojeNoFuso(FUSO, new Date('2026-12-06T01:30:00Z'))).toBe('2026-12-05')
  })
})

describe('rotuloDistancia', () => {
  it('abaixo de 1 km, em metros', () => {
    expect(rotuloDistancia(300)).toBe('a cerca de 300 m do local')
    expect(rotuloDistancia(100)).toBe('a cerca de 100 m do local')
  })
  it('a partir de 1 km, em quilômetros com vírgula e uma casa; quilômetro inteiro sem a casa', () => {
    expect(rotuloDistancia(1000)).toBe('a cerca de 1 km do local')
    expect(rotuloDistancia(2000)).toBe('a cerca de 2 km do local')
    expect(rotuloDistancia(2400)).toBe('a cerca de 2,4 km do local')
    expect(rotuloDistancia(12300)).toBe('a cerca de 12,3 km do local')
  })
})

describe('rótulos do painel', () => {
  it('nenhum rótulo usa as palavras antigas de controle', () => {
    const todos = [...Object.values(ROTULO_ENTRADA_PAINEL), ...Object.values(ROTULO_SAIDA_PAINEL)].join(' | ')
    expect(todos).not.toMatch(/check-?in|check-?out|atrasad|falta|fora do local|sem resposta|pendente/i)
    expect(ROTULO_ENTRADA_PAINEL).toEqual({
      presente: 'chegou', atrasado: 'chegou depois do início', fora_do_local: 'a caminho', sem_resposta: 'sem confirmação', aguardando: 'aguardando',
    })
  })
})
