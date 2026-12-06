import { describe, it, expect } from 'vitest'
import { diasNoPeriodo, hojeNoFuso, limitesDoPeriodo, MSG_PERIODO_INVERTIDO, MSG_PERIODO_INVALIDO, MSG_PERIODO_LONGO, validarPeriodo } from '../src/shared/painel'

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
