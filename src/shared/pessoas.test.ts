import { describe, it, expect } from 'vitest'
import { emailValido, normalizarEmail, validarPessoa, verificarUltimoAdmin, MENSAGEM_ULTIMO_ADMIN } from './pessoas'
import type { Pessoa } from './gestao'

const p = (id: string, perfil: Pessoa['perfil'], ativo = true): Pessoa => ({
  id, nome: id, email: `${id}@exemplo.com`, perfil, ativo, ministerioIds: [],
})

describe('normalizarEmail e emailValido', () => {
  it('põe em minúsculas e tira espaços das pontas', () => {
    expect(normalizarEmail('  Ana.Souza@Exemplo.COM ')).toBe('ana.souza@exemplo.com')
  })
  it('valida o formato', () => {
    expect(emailValido('ana@exemplo.com')).toBe(true)
    expect(emailValido('ana@exemplo')).toBe(false)
    expect(emailValido('ana exemplo@x.com')).toBe(false)
    expect(emailValido('')).toBe(false)
    expect(emailValido('@exemplo.com')).toBe(false)
  })
})

describe('validarPessoa', () => {
  it('pede nome e e-mail válido', () => {
    expect(validarPessoa({ nome: ' ', email: 'x' })).toEqual(['Informe o nome.', 'Informe um e-mail válido.'])
    expect(validarPessoa({ nome: 'Ana', email: 'ana@exemplo.com' })).toEqual([])
  })
})

describe('verificarUltimoAdmin', () => {
  const lista = [p('ana', 'admin'), p('bruno', 'lider'), p('zeca', 'admin', false)]
  it('bloqueia desativar ou rebaixar o único admin ativo', () => {
    expect(verificarUltimoAdmin(lista, 'ana', { perfil: 'admin', ativo: false })).toBe(MENSAGEM_ULTIMO_ADMIN)
    expect(verificarUltimoAdmin(lista, 'ana', { perfil: 'lider', ativo: true })).toBe(MENSAGEM_ULTIMO_ADMIN)
  })
  it('libera quando continua admin ativo', () => {
    expect(verificarUltimoAdmin(lista, 'ana', { perfil: 'admin', ativo: true })).toBeNull()
  })
  it('libera quando há outro admin ativo', () => {
    const duas = [...lista, p('dora', 'admin')]
    expect(verificarUltimoAdmin(duas, 'ana', { perfil: 'voluntario', ativo: false })).toBeNull()
  })
  it('não se aplica a quem não é admin ativo', () => {
    expect(verificarUltimoAdmin(lista, 'bruno', { perfil: 'voluntario', ativo: false })).toBeNull()
    expect(verificarUltimoAdmin(lista, 'zeca', { perfil: 'voluntario', ativo: false })).toBeNull()
  })
})
