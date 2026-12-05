import { describe, it, expect } from 'vitest'
import { emailAdminValido, FUSO_PADRAO, FUSOS_BRASIL, fusoValido, validarNovaIgreja } from './plataforma'

describe('fusos do Brasil', () => {
  it('o padrão é São Paulo e todos os fusos da lista existem', () => {
    expect(FUSO_PADRAO).toBe('America/Sao_Paulo')
    expect(FUSOS_BRASIL.map((f) => f.id)).toContain('America/Sao_Paulo')
    expect(FUSOS_BRASIL.map((f) => f.id)).toContain('America/Manaus')
    for (const f of FUSOS_BRASIL) expect(fusoValido(f.id)).toBe(true)
  })
  it('recusa fuso que não existe ou vazio', () => {
    expect(fusoValido('Marte/Olimpo')).toBe(false)
    expect(fusoValido('')).toBe(false)
    expect(fusoValido('   ')).toBe(false)
  })
})

describe('emailAdminValido', () => {
  it('aceita e-mails comuns, com caixa e espaços nas pontas', () => {
    expect(emailAdminValido('ana@exemplo.com')).toBe(true)
    expect(emailAdminValido('  Ana.Souza@Exemplo.com.br ')).toBe(true)
  })
  it('recusa e-mails malformados', () => {
    for (const e of ['', 'ana', 'ana@', '@exemplo.com', 'ana@exemplo', 'ana@@exemplo.com', 'a na@exemplo.com', 'ana@exemplo.', 'ana@.com']) {
      expect(emailAdminValido(e), e).toBe(false)
    }
  })
})

describe('validarNovaIgreja', () => {
  const boa = { nome: 'Igreja Exemplo', cidade: 'Cidade Exemplo', fuso: 'America/Sao_Paulo', emailAdmin: 'ana@exemplo.com' }
  it('sem erros quando está tudo certo', () => {
    expect(validarNovaIgreja(boa)).toEqual([])
  })
  it('lista cada problema em português', () => {
    expect(validarNovaIgreja({ ...boa, nome: '  ' })).toEqual(['Informe o nome da igreja'])
    expect(validarNovaIgreja({ ...boa, fuso: 'Marte/Olimpo' })).toEqual(['Fuso horário inválido'])
    expect(validarNovaIgreja({ ...boa, emailAdmin: 'ana' })).toEqual(['Informe um e-mail válido para o administrador'])
    expect(validarNovaIgreja({ nome: '', cidade: '', fuso: '', emailAdmin: '' })).toHaveLength(3)
  })
})
