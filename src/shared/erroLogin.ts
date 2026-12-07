/**
 * Quando o login com Google falha, o Supabase devolve a pessoa ao app com o motivo no endereço
 * (na busca, no fragmento ou nos dois). Devolve a mensagem para a tela de entrada, ou null se não houve erro.
 */
export function erroDeLoginNoEndereco(endereco: string): string | null {
  let url: URL
  try {
    url = new URL(endereco)
  } catch {
    return null
  }
  const fragmento = new URLSearchParams(url.hash.replace(/^#/, ''))
  const ler = (chave: string) => url.searchParams.get(chave) ?? fragmento.get(chave)
  const erro = ler('error')
  const descricao = ler('error_description')
  if (!erro && !descricao) return null
  if (erro === 'access_denied') return 'Você cancelou a entrada com o Google. Toque em Entrar com Google para tentar de novo.'
  const motivo = (descricao ?? erro ?? '').trim()
  return `Não foi possível entrar com o Google. Tente de novo em instantes. Se continuar, avise quem cuida do app. Motivo informado: ${motivo}`
}

/** O mesmo endereço sem os campos de erro do login, para a mensagem não voltar ao recarregar. */
export function semErroDeLogin(endereco: string): string {
  const url = new URL(endereco)
  const CAMPOS = ['error', 'error_code', 'error_description']
  for (const c of CAMPOS) url.searchParams.delete(c)
  const fragmento = new URLSearchParams(url.hash.replace(/^#/, ''))
  if (CAMPOS.some((c) => fragmento.has(c))) url.hash = ''
  return url.pathname + url.search + url.hash
}
