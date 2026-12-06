import { describe, it, expect } from 'vitest'
import { menuDaSessao } from './menus'

const rotulos = (m: ReturnType<typeof menuDaSessao>) => m.map((i) => i.rotulo)

describe('menuDaSessao', () => {
  it('voluntário', () => expect(rotulos(menuDaSessao('voluntario', false))).toEqual(['Início', 'Histórico', 'Perfil']))
  it('líder', () => expect(rotulos(menuDaSessao('lider', false))).toEqual(['Painel', 'Escalas', 'Relatório', 'Minhas escalas']))
  it('consulta', () => expect(rotulos(menuDaSessao('consulta', false))).toEqual(['Painel', 'Relatório', 'Minhas escalas']))
  it('admin', () =>
    expect(rotulos(menuDaSessao('admin', false))).toEqual(['Painel', 'Escalas', 'Relatório', 'Configurações', 'Minhas escalas']))
  it('dono sem vínculo', () => expect(rotulos(menuDaSessao(null, true))).toEqual(['Igrejas', 'Números']))
  it('dono com vínculo soma os itens da plataforma', () =>
    expect(rotulos(menuDaSessao('consulta', true))).toEqual(['Painel', 'Relatório', 'Minhas escalas', 'Igrejas', 'Números']))
})
