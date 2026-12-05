import { describe, it, expect, vi } from 'vitest'
import { ErroLocalizacao, lerLocalizacao, OPCOES_LEITURA } from './localizacao'

function geoFalso(resposta: { ok: { latitude: number; longitude: number; accuracy: number } } | { codigo: number }) {
  const getCurrentPosition = vi.fn((ok: PositionCallback, falha?: PositionErrorCallback | null, _opcoes?: PositionOptions) => {
    if ('ok' in resposta) ok({ coords: resposta.ok } as GeolocationPosition)
    else falha?.({ code: resposta.codigo } as GeolocationPositionError)
  })
  const watchPosition = vi.fn()
  return { geo: { getCurrentPosition, watchPosition, clearWatch: vi.fn() } as unknown as Geolocation, getCurrentPosition, watchPosition }
}

describe('lerLocalizacao', () => {
  it('lê uma vez, com alta precisão, 15 s e sem posição guardada', async () => {
    const { geo, getCurrentPosition, watchPosition } = geoFalso({ ok: { latitude: -26.2433, longitude: -48.6384, accuracy: 12 } })
    expect(await lerLocalizacao(geo)).toEqual({ lat: -26.2433, lng: -48.6384, precisaoM: 12 })
    expect(getCurrentPosition).toHaveBeenCalledTimes(1)
    expect(getCurrentPosition.mock.calls[0][2]).toEqual({ enableHighAccuracy: true, timeout: 15000, maximumAge: 0 })
    expect(OPCOES_LEITURA.maximumAge).toBe(0)
    expect(watchPosition).not.toHaveBeenCalled()
  })

  it.each([
    [1, 'permissao_negada'],
    [2, 'indisponivel'],
    [3, 'tempo_esgotado'],
  ])('código %i vira %s', async (codigo, motivo) => {
    const { geo } = geoFalso({ codigo })
    await expect(lerLocalizacao(geo)).rejects.toMatchObject({ motivo })
  })

  it('sem geolocalização no navegador: sem_suporte', async () => {
    const erro = await lerLocalizacao({} as Geolocation).catch((e: unknown) => e)
    expect(erro).toBeInstanceOf(ErroLocalizacao)
    expect((erro as ErroLocalizacao).motivo).toBe('sem_suporte')
  })
})
