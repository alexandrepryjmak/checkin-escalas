import { describe, it, expect, beforeEach } from 'vitest'
import { dadosDemo, definirPerfilDemo, reiniciarDemo, IGREJA_DEMO } from './dadosDemo'
import { PERFIS } from './demo'

beforeEach(() => reiniciarDemo())

describe('dadosDemo.carregarSessao', () => {
  it('cada perfil de demonstração entra na igreja Transforme com o perfil certo', async () => {
    for (const p of PERFIS.filter((x) => x.id !== 'dono')) {
      definirPerfilDemo(p.id)
      const { vinculos, dono } = await dadosDemo.carregarSessao()
      expect(dono).toBe(false)
      expect(vinculos).toHaveLength(1)
      expect(vinculos[0].perfil).toBe(p.id)
      expect(vinculos[0].igrejaNome).toBe('Transforme')
    }
  })
  it('o dono da plataforma não tem vínculo e é dono', async () => {
    definirPerfilDemo('dono')
    expect(await dadosDemo.carregarSessao()).toEqual({ vinculos: [], dono: true })
  })
})

describe('dadosDemo, termo', () => {
  it('começa sem aceite, aceita e revoga', async () => {
    expect(await dadosDemo.termoAceito(IGREJA_DEMO.id)).toBe(false)
    await dadosDemo.aceitarTermo(IGREJA_DEMO.id)
    expect(await dadosDemo.termoAceito(IGREJA_DEMO.id)).toBe(true)
    await dadosDemo.revogarTermo(IGREJA_DEMO.id)
    expect(await dadosDemo.termoAceito(IGREJA_DEMO.id)).toBe(false)
  })
})
