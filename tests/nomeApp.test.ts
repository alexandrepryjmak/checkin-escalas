import { describe, it, expect } from 'vitest'
import { nomeCurto } from '../src/shared/nomeApp'

describe('nomeCurto', () => {
  it('segue o nome do app: inteiro quando cabe', () => {
    expect(nomeCurto('Chegou')).toBe('Chegou')
    expect(nomeCurto('  Escala  Viva ')).toBe('Escala Viva')
  })
  it('primeira palavra quando o nome é longo', () => {
    expect(nomeCurto('Check-in de Escalas')).toBe('Check-in')
    expect(nomeCurto('Presença Transforme')).toBe('Presença')
  })
  it('corta em 12 letras quando nem a primeira palavra cabe', () => {
    expect(nomeCurto('Voluntariômetro Geral')).toBe('Voluntariôme')
  })
})
