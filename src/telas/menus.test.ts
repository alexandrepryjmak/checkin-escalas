import { describe, it, expect } from 'vitest'
import { menuDaSessao } from './menus'

const rotulos = (m: ReturnType<typeof menuDaSessao>) => m.map((i) => i.rotulo)

describe('menuDaSessao', () => {
  it('voluntário', () => expect(rotulos(menuDaSessao('voluntario', false))).toEqual(['Início', 'Histórico', 'Perfil']))
  it('líder', () => expect(rotulos(menuDaSessao('lider', false))).toEqual(['Quem já chegou', 'Painel', 'Escalas', 'Relatórios', 'Minhas escalas']))
  it('consulta', () => expect(rotulos(menuDaSessao('consulta', false))).toEqual(['Quem já chegou', 'Painel', 'Relatórios', 'Minhas escalas']))
  it('admin', () =>
    expect(rotulos(menuDaSessao('admin', false))).toEqual(['Quem já chegou', 'Painel', 'Escalas', 'Relatórios', 'Configurações', 'Minhas escalas']))
  it('caminhos do painel e dos relatórios', () => {
    const m = menuDaSessao('admin', false)
    expect(m.find((i) => i.rotulo === 'Painel')?.caminho).toBe('/indicadores')
    expect(m.find((i) => i.rotulo === 'Relatórios')?.caminho).toBe('/relatorios')
    expect(m.find((i) => i.rotulo === 'Quem já chegou')?.caminho).toBe('/painel')
  })
  it('dono sem vínculo', () => expect(rotulos(menuDaSessao(null, true))).toEqual(['Igrejas', 'Números']))
  it('dono com vínculo soma os itens da plataforma', () =>
    expect(rotulos(menuDaSessao('consulta', true))).toEqual(['Quem já chegou', 'Painel', 'Relatórios', 'Minhas escalas', 'Igrejas', 'Números']))
})
