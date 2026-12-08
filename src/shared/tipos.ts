export type Ponto = { lat: number; lng: number }

export type SituacaoEntrada = 'aguardando' | 'presente' | 'atrasado' | 'fora_do_local' | 'sem_resposta'

export type SituacaoSaida = 'aguardando' | 'confirmada' | 'encerrada_antes' | 'nao_confirmada'

export type Perfil = 'admin' | 'lider' | 'consulta' | 'voluntario'

/** Ligação de uma pessoa com uma igreja: o que a sessão sabe sobre quem entrou. */
export type Vinculo = {
  id: string
  igrejaId: string
  igrejaNome: string
  nome: string
  email: string
  perfil: Perfil
  ministerioIds: string[]
  /**
   * Ministérios que a pessoa lidera (perfil líder): os ligados diretamente e os que estão abaixo das unidades
   * que ela lidera (checkin.ministerios_que_lidero). Vazio para os demais perfis. O banco decide de verdade.
   */
  ministeriosLiderados: string[]
}
