/** Motivos tipados de falha na leitura da localização. */
export type MotivoLocalizacao = 'permissao_negada' | 'indisponivel' | 'tempo_esgotado' | 'sem_suporte'

export class ErroLocalizacao extends Error {
  constructor(public readonly motivo: MotivoLocalizacao) {
    super(motivo)
    this.name = 'ErroLocalizacao'
  }
}

export type Leitura = { lat: number; lng: number; precisaoM: number }

/** Opções fixas: alta precisão, até 15 s e nunca uma posição guardada de antes. */
export const OPCOES_LEITURA: PositionOptions = { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }

/**
 * Lê a localização UMA vez, no instante do toque. Nada de watchPosition nem leitura em segundo plano:
 * é o que o termo de consentimento promete.
 */
export function lerLocalizacao(
  geo: Geolocation | undefined = typeof navigator === 'undefined' ? undefined : navigator.geolocation,
): Promise<Leitura> {
  return new Promise((resolver, rejeitar) => {
    if (!geo || typeof geo.getCurrentPosition !== 'function') {
      rejeitar(new ErroLocalizacao('sem_suporte'))
      return
    }
    geo.getCurrentPosition(
      (p) => resolver({ lat: p.coords.latitude, lng: p.coords.longitude, precisaoM: p.coords.accuracy }),
      (e) => {
        // 1 = PERMISSION_DENIED, 2 = POSITION_UNAVAILABLE, 3 = TIMEOUT
        const motivo: MotivoLocalizacao = e.code === 1 ? 'permissao_negada' : e.code === 3 ? 'tempo_esgotado' : 'indisponivel'
        rejeitar(new ErroLocalizacao(motivo))
      },
      OPCOES_LEITURA,
    )
  })
}
