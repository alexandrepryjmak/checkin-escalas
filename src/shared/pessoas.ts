import type { Pessoa } from './gestao'
import type { Perfil } from './tipos'

export const MENSAGEM_ULTIMO_ADMIN =
  'Esta é a única pessoa administradora ativa da igreja. Torne outra pessoa administradora antes de desativar ou mudar este perfil.'

export function normalizarEmail(email: string): string {
  return email.trim().toLowerCase()
}

/** Formato simples: algo@dominio.ext, sem espaços. A confirmação real é o login Google. */
export function emailValido(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizarEmail(email))
}

export function validarPessoa(p: { nome: string; email: string }): string[] {
  const erros: string[] = []
  if (p.nome.trim() === '') erros.push('Informe o nome.')
  if (!emailValido(p.email)) erros.push('Informe um e-mail válido.')
  return erros
}

/**
 * Texto de erro quando a mudança deixaria a igreja sem administrador ativo; nulo quando pode.
 * Vale para qualquer pessoa, inclusive para quem está logado: o admin não se desativa nem se rebaixa sendo o único.
 */
export function verificarUltimoAdmin(
  pessoas: Pessoa[],
  id: string,
  depois: { perfil: Perfil; ativo: boolean },
): string | null {
  const atual = pessoas.find((x) => x.id === id)
  if (!atual || atual.perfil !== 'admin' || !atual.ativo) return null
  if (depois.perfil === 'admin' && depois.ativo) return null
  const outros = pessoas.filter((x) => x.id !== id && x.perfil === 'admin' && x.ativo)
  return outros.length === 0 ? MENSAGEM_ULTIMO_ADMIN : null
}

/** Chave de comparação de nome de ministério: igual ao índice único do banco (minúsculas, sem espaços nas pontas). */
export function chaveMinisterio(nome: string): string {
  return nome.trim().toLowerCase()
}
