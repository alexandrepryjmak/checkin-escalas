import { describe, it, expect } from 'vitest'
import { distanciaAproximada, distanciaMetros, dentroDoRaio } from '../src/shared/geo'

describe('distanciaMetros', () => {
  it('é zero para o mesmo ponto', () => {
    const p = { lat: -26.2433, lng: -48.6384 }
    expect(distanciaMetros(p, p)).toBe(0)
  })

  it('calcula cerca de 111 m para 0,001 grau de longitude no equador', () => {
    expect(distanciaMetros({ lat: 0, lng: 0 }, { lat: 0, lng: 0.001 })).toBeCloseTo(111.2, 0)
  })
})

describe('dentroDoRaio', () => {
  it('aceita ponto bem dentro do raio', () => {
    expect(dentroDoRaio(90, 10, 100)).toBe(true)
  })

  it('compensa precisão ruim a favor do voluntário', () => {
    expect(dentroDoRaio(130, 50, 100)).toBe(true)
  })

  it('limita a precisão considerada a 150 m', () => {
    expect(dentroDoRaio(400, 2000, 100)).toBe(false)
  })
})

describe('distanciaAproximada', () => {
  it('arredonda aos 100 metros mais próximos', () => {
    expect(distanciaAproximada(2001.5)).toBe(2000)
    expect(distanciaAproximada(2350)).toBe(2400)
    expect(distanciaAproximada(249)).toBe(200)
  })
  it('nunca guarda menos de 100 metros', () => {
    expect(distanciaAproximada(101)).toBe(100)
    expect(distanciaAproximada(30)).toBe(100)
  })
})
