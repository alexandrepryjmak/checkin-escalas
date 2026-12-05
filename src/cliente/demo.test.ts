import { describe, it, expect } from 'vitest'
import { calcularModoDemo, PERFIS } from './demo'

describe('calcularModoDemo', () => {
  it('é verdadeiro quando a URL do Supabase está vazia', () => {
    expect(calcularModoDemo('', '')).toBe(true)
    expect(calcularModoDemo(undefined, '')).toBe(true)
  })
  it('é verdadeiro com ?demo=1 mesmo com Supabase configurado', () => {
    expect(calcularModoDemo('https://exemplo.supabase.co', '?demo=1')).toBe(true)
  })
  it('é falso com Supabase configurado e sem ?demo=1', () => {
    expect(calcularModoDemo('https://exemplo.supabase.co', '')).toBe(false)
  })
  it('oferece os cinco perfis', () => {
    expect(PERFIS.map((p) => p.id)).toEqual(['admin', 'lider', 'consulta', 'voluntario', 'dono'])
  })
})
