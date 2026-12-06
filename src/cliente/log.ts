import type { Dados } from './dados'

type Contexto = { dados: Dados; igrejaId: string }
let contexto: Contexto | null = null

/** Chamado pela área de Configurações: diz em qual igreja e por qual porta as ações são registradas. */
export function definirContextoLog(dados: Dados, igrejaId: string | null): void {
  contexto = igrejaId ? { dados, igrejaId } : null
}

/**
 * Registra uma ação do administrador no registro da igreja.
 * Texto curto em português; não coloque localização nem e-mail de outras pessoas (só o alvo da ação).
 */
export async function registrarAcao(acao: string, alvo: string): Promise<void> {
  if (!contexto) throw new Error('Registro de ações sem igreja ativa')
  await contexto.dados.registrarAcao(contexto.igrejaId, acao, alvo)
}

/**
 * Depois de uma gravação que já deu certo: tenta registrar a ação e, se o registro falhar, devolve um aviso
 * em vez de lançar, para a tela não parecer que a gravação falhou.
 */
export async function registrarAcaoSemFalhar(acao: string, alvo: string): Promise<string | null> {
  try {
    await registrarAcao(acao, alvo)
    return null
  } catch {
    return 'A alteração foi salva, mas não foi possível registrá-la no registro de ações.'
  }
}
