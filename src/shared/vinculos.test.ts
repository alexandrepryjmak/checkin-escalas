import { describe, it, expect } from 'vitest'
import { escolherVinculo } from './vinculos'
import { aceiteValido, perfilExigeTermo, VERSAO_TERMO } from './termo'
import type { Vinculo } from './tipos'

const v = (igrejaId: string): Vinculo => ({
  id: `v-${igrejaId}`, igrejaId, igrejaNome: igrejaId, nome: 'Bruno Lima',
  email: 'bruno.lima@exemplo.com', perfil: 'voluntario', ministerioIds: [],
})

describe('escolherVinculo', () => {
  it('sem vínculos devolve nulo', () => {
    expect(escolherVinculo([], 'a')).toBeNull()
  })
  it('usa a igreja lembrada quando ela existe', () => {
    expect(escolherVinculo([v('a'), v('b')], 'b')?.igrejaId).toBe('b')
  })
  it('cai no primeiro quando a igreja lembrada não existe mais ou não há lembrança', () => {
    expect(escolherVinculo([v('a'), v('b')], 'z')?.igrejaId).toBe('a')
    expect(escolherVinculo([v('a'), v('b')], null)?.igrejaId).toBe('a')
  })
})

describe('termo', () => {
  it('a versão é 2026-12-v1', () => {
    expect(VERSAO_TERMO).toBe('2026-12-v1')
  })
  it('só vale o aceite da versão atual e não revogado', () => {
    expect(aceiteValido(null)).toBe(false)
    expect(aceiteValido({ versao: VERSAO_TERMO, revogadoEm: null })).toBe(true)
    expect(aceiteValido({ versao: VERSAO_TERMO, revogadoEm: '2026-12-06T10:00:00Z' })).toBe(false)
    expect(aceiteValido({ versao: '2026-01-v0', revogadoEm: null })).toBe(false)
  })
  it('só o voluntário precisa do termo antes do check-in', () => {
    expect(perfilExigeTermo('voluntario')).toBe(true)
    expect(perfilExigeTermo('lider')).toBe(false)
    expect(perfilExigeTermo('admin')).toBe(false)
    expect(perfilExigeTermo('consulta')).toBe(false)
  })
})
