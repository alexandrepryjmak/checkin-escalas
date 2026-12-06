import { describe, it, expect } from 'vitest'
import { menuDaSessao } from './menus'

const rotulos = (m: ReturnType<typeof menuDaSessao>) => m.map((i) => i.rotulo)

describe('menuDaSessao', () => {
  it('voluntário', () => expect(rotulos(menuDaSessao('voluntario', false))).toEqual(['Início', 'Histórico', 'Perfil']))
  it('líder', () => expect(rotulos(menuDaSessao('lider', false))).toEqual(['Quem já chegou', 'Escalas', 'Participação', 'Minhas escalas']))
  it('consulta', () => expect(rotulos(menuDaSessao('consulta', false))).toEqual(['Quem já chegou', 'Participação', 'Minhas escalas']))
  it('admin', () =>
    expect(rotulos(menuDaSessao('admin', false))).toEqual(['Quem já chegou', 'Escalas', 'Participação', 'Configurações', 'Minhas escalas']))
  it('dono sem vínculo', () => expect(rotulos(menuDaSessao(null, true))).toEqual(['Igrejas', 'Números']))
  it('dono com vínculo soma os itens da plataforma', () =>
    expect(rotulos(menuDaSessao('consulta', true))).toEqual(['Quem já chegou', 'Participação', 'Minhas escalas', 'Igrejas', 'Números']))
})
