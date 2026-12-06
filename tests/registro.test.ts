import { describe, it, expect } from 'vitest'
import { autorDoRegistro } from '../src/shared/gestao'

describe('autorDoRegistro', () => {
  it('usa o nome da pessoa quando ela tem vínculo na igreja', () => {
    expect(autorDoRegistro('Ana Souza', 'Local criado')).toBe('Ana Souza')
  })
  it('linhas gravadas pelas funções do dono aparecem como Dono da plataforma', () => {
    expect(autorDoRegistro(undefined, 'Igreja criada pelo dono da plataforma')).toBe('Dono da plataforma')
    expect(autorDoRegistro(undefined, 'Administrador adicionado pelo dono da plataforma')).toBe('Dono da plataforma')
  })
  it('sem vínculo e sem ser ação do dono, a pessoa foi removida', () => {
    expect(autorDoRegistro(undefined, 'Local criado')).toBe('Pessoa removida')
  })
})
