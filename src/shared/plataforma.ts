/** O que o dono da plataforma vê e faz. Só contagens e dados da igreja: nunca pessoas, escalas ou localização. */

export type IgrejaPlataforma = { id: string; nome: string; cidade: string; fuso: string; ativa: boolean }

export type NovaIgreja = { nome: string; cidade: string; fuso: string; emailAdmin: string }

/** Uma linha por igreja, só números. Não existe campo de pessoa aqui, de propósito. */
export type NumerosIgreja = {
  igrejaId: string
  igreja: string
  cidade: string
  ativa: boolean
  /** Vínculos ativos. */
  pessoas: number
  /** Itens de escala com início nos últimos 30 dias. */
  escalas30d: number
  /** Registros de entrada dos últimos 30 dias. */
  checkins30d: number
}

export const FUSO_PADRAO = 'America/Sao_Paulo'

/** Os fusos horários do Brasil (nomes IANA). Qualquer outro nome IANA vale pela opção de digitar. */
export const FUSOS_BRASIL: { id: string; rotulo: string }[] = [
  { id: 'America/Sao_Paulo', rotulo: 'Brasília (São Paulo, Rio, Sul, Sudeste)' },
  { id: 'America/Noronha', rotulo: 'Fernando de Noronha' },
  { id: 'America/Belem', rotulo: 'Belém' },
  { id: 'America/Fortaleza', rotulo: 'Fortaleza' },
  { id: 'America/Recife', rotulo: 'Recife' },
  { id: 'America/Araguaina', rotulo: 'Araguaína' },
  { id: 'America/Maceio', rotulo: 'Maceió' },
  { id: 'America/Bahia', rotulo: 'Salvador' },
  { id: 'America/Santarem', rotulo: 'Santarém' },
  { id: 'America/Campo_Grande', rotulo: 'Campo Grande' },
  { id: 'America/Cuiaba', rotulo: 'Cuiabá' },
  { id: 'America/Porto_Velho', rotulo: 'Porto Velho' },
  { id: 'America/Boa_Vista', rotulo: 'Boa Vista' },
  { id: 'America/Manaus', rotulo: 'Manaus' },
  { id: 'America/Eirunepe', rotulo: 'Eirunepé' },
  { id: 'America/Rio_Branco', rotulo: 'Rio Branco' },
]

// As mensagens são as mesmas que o banco devolve (0009_dono.sql).
export const MSG_NOME_IGREJA = 'Informe o nome da igreja'
export const MSG_FUSO_INVALIDO = 'Fuso horário inválido'
export const MSG_EMAIL_ADMIN = 'Informe um e-mail válido para o administrador'
export const MSG_DONO_ADMIN = 'O dono da plataforma não pode ser administrador de uma igreja'
export const MSG_IGREJA_NAO_ENCONTRADA = 'Igreja não encontrada'

/** Mesma regra do banco: algo antes do @, e um domínio com pelo menos um ponto. */
export function emailAdminValido(email: string): boolean {
  const e = email.trim()
  return e.length <= 254 && /^[^@\s]+@[^@\s.]+(\.[^@\s.]+)+$/.test(e)
}

export function fusoValido(fuso: string): boolean {
  if (fuso.trim() === '') return false
  try {
    new Intl.DateTimeFormat('pt-BR', { timeZone: fuso.trim() })
    return true
  } catch {
    return false
  }
}

/** Erros em português, na ordem em que aparecem no formulário; vazia quando a igreja pode ser criada. */
export function validarNovaIgreja(n: NovaIgreja): string[] {
  const erros: string[] = []
  if (n.nome.trim() === '') erros.push(MSG_NOME_IGREJA)
  if (!fusoValido(n.fuso)) erros.push(MSG_FUSO_INVALIDO)
  if (!emailAdminValido(n.emailAdmin)) erros.push(MSG_EMAIL_ADMIN)
  return erros
}
