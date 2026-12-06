import type { Perfil } from './tipos'

export type Local = { id: string; nome: string; endereco: string; lat: number; lng: number; raioM: number }
export type NovoLocal = Omit<Local, 'id'>

export type Ministerio = { id: string; nome: string }

export type Pessoa = { id: string; nome: string; email: string; perfil: Perfil; ativo: boolean; ministerioIds: string[] }
export type NovaPessoa = Omit<Pessoa, 'id'>

/** Uma linha do registro de ações: quem fez o quê, e em quê. Nunca guarda localização. */
export type EntradaLog = { id: string; em: string; quem: string; acao: string; alvo: string }

export const MENSAGEM_EMAIL_DUPLICADO = 'Este e-mail já está cadastrado'

/** Lançado pela porta de dados quando o e-mail já existe na igreja. */
export class EmailJaCadastrado extends Error {
  constructor() {
    super(MENSAGEM_EMAIL_DUPLICADO)
    this.name = 'EmailJaCadastrado'
  }
}

export const MENSAGEM_MINISTERIO_DUPLICADO = 'Já existe um ministério com este nome.'

/** Lançado quando o nome do ministério já existe na igreja (sem diferenciar caixa nem espaços das pontas). */
export class MinisterioJaExiste extends Error {
  constructor() {
    super(MENSAGEM_MINISTERIO_DUPLICADO)
    this.name = 'MinisterioJaExiste'
  }
}

export type ResultadoImportacao = { criadas: number; jaCadastradas: number; ministeriosCriados: number }
