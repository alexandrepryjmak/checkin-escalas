import { describe, expect, it } from 'vitest'
import { historicoInicial } from './historicoDemo'

describe('historicoInicial', () => {
  it('fora do modo demonstração não gera nada; no modo demonstração gera o histórico até ontem', () => {
    const agora = new Date('2026-12-08T15:00:00Z')
    expect(historicoInicial(false, agora)).toEqual({ pessoas: [], eventos: [], itens: [], registros: [], totais: [] })
    const h = historicoInicial(true, agora)
    expect(h.itens.length).toBeGreaterThan(300)
    expect(h.itens.every((i) => i.inicio.getTime() < new Date('2026-12-08T03:00:00Z').getTime())).toBe(true)
  })
})
