export type Ponto = { lat: number; lng: number }

export type SituacaoEntrada = 'aguardando' | 'presente' | 'atrasado' | 'fora_do_local' | 'sem_resposta'

export type SituacaoSaida = 'aguardando' | 'confirmada' | 'encerrada_antes' | 'nao_confirmada'

export type Perfil = 'admin' | 'lider' | 'consulta' | 'voluntario'
