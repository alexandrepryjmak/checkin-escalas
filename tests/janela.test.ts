import { describe, it, expect } from 'vitest'
import { janela } from '../src/shared/janela'
import { REGRAS_PADRAO, validarRegras } from '../src/shared/regras'

/** Data para o horário local (UTC-3) em 2026-12-06; diaSeguinte soma 24 h. */
export function h(hhmm: string, diaSeguinte = false): Date {
  const [hh, mm] = hhmm.split(':').map(Number)
  const base = Date.UTC(2026, 11, 6, hh + 3, mm)
  return new Date(base + (diaSeguinte ? 24 * 3600_000 : 0))
}

describe('janela', () => {
  it('calcula os horários para início 19h00 e fim 21h00', () => {
    const j = janela(h('19:00'), h('21:00'), REGRAS_PADRAO)
    expect(j.abre).toEqual(h('18:30'))
    expect(j.avisoEntrada).toEqual(h('18:50'))
    expect(j.limiteAtraso).toEqual(h('19:15'))
    expect(j.fecha).toEqual(h('20:00'))
    expect(j.avisoSaida).toEqual(h('21:00'))
  })

  it('atravessa a meia-noite quando o início é 23h30', () => {
    const j = janela(h('23:30'), h('01:30', true), REGRAS_PADRAO)
    expect(j.abre).toEqual(h('23:00'))
    expect(j.limiteAtraso).toEqual(h('23:45'))
    expect(j.fecha).toEqual(h('00:30', true))
    expect(j.avisoSaida).toEqual(h('01:30', true))
  })
})

describe('validarRegras, teto de 24 horas', () => {
  it('aceita 1440 e recusa 1441 em aviso, abertura e fechamento', () => {
    expect(validarRegras({ ...REGRAS_PADRAO, avisoMin: 1440, abreMin: 1440, fechaMin: 1440 })).toEqual([])
    expect(validarRegras({ ...REGRAS_PADRAO, avisoMin: 1441, abreMin: 1441 }).length).toBeGreaterThan(0)
    expect(validarRegras({ ...REGRAS_PADRAO, fechaMin: 1441 }).length).toBeGreaterThan(0)
  })
})

describe('validarRegras', () => {
  it('aceita as regras padrão sem erros', () => {
    expect(validarRegras(REGRAS_PADRAO)).toEqual([])
  })

  it('rejeita fecha antes da tolerância', () => {
    expect(validarRegras({ ...REGRAS_PADRAO, fechaMin: 10 }).length).toBeGreaterThan(0)
  })

  it('rejeita minutos negativos ou não inteiros', () => {
    expect(validarRegras({ ...REGRAS_PADRAO, avisoMin: -1 }).length).toBeGreaterThan(0)
    expect(validarRegras({ ...REGRAS_PADRAO, toleranciaMin: 1.5 }).length).toBeGreaterThan(0)
  })

  it('rejeita aviso que sairia antes da abertura da janela', () => {
    expect(validarRegras({ ...REGRAS_PADRAO, avisoMin: 45, abreMin: 30 }).length).toBeGreaterThan(0)
  })

  it('rejeita raio fora de 20 a 5000 m', () => {
    expect(validarRegras({ ...REGRAS_PADRAO, raioPadraoM: 19 }).length).toBeGreaterThan(0)
    expect(validarRegras({ ...REGRAS_PADRAO, raioPadraoM: 5001 }).length).toBeGreaterThan(0)
  })

  it('rejeita guarda fora de 1 a 60 meses', () => {
    expect(validarRegras({ ...REGRAS_PADRAO, guardaMeses: 0 }).length).toBeGreaterThan(0)
    expect(validarRegras({ ...REGRAS_PADRAO, guardaMeses: 61 }).length).toBeGreaterThan(0)
  })

  it('rejeita perfis inválidos em local exato', () => {
    const r = { ...REGRAS_PADRAO, localExatoPara: ['admin', 'voluntario'] } as never
    expect(validarRegras(r).length).toBeGreaterThan(0)
  })

  it('não usa travessão nas mensagens', () => {
    const erros = validarRegras({ ...REGRAS_PADRAO, avisoMin: -1, fechaMin: 1, raioPadraoM: 1, guardaMeses: 0 })
    expect(erros.length).toBeGreaterThan(0)
    for (const e of erros) expect(e).not.toContain('—')
  })
})

describe('validarRegras, hora do lembrete da véspera', () => {
  it('aceita de 0 a 23 e recusa fora disso ou fração', () => {
    expect(REGRAS_PADRAO.vesperaHora).toBe(18)
    expect(validarRegras({ ...REGRAS_PADRAO, vesperaHora: 0 })).toEqual([])
    expect(validarRegras({ ...REGRAS_PADRAO, vesperaHora: 23 })).toEqual([])
    for (const v of [24, -1, 18.5, NaN]) {
      expect(validarRegras({ ...REGRAS_PADRAO, vesperaHora: v })).toEqual(['A hora do lembrete da véspera deve ser um número inteiro de 0 a 23.'])
    }
  })
})
