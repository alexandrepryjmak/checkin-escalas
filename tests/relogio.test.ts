import { describe, it, expect } from 'vitest'
import { agoraFixo } from './relogio'

describe('agoraFixo', () => {
  it('é domingo às 19h em America/Sao_Paulo', () => {
    const partes = new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      weekday: 'long',
      hour: '2-digit',
      hour12: false,
    }).format(agoraFixo())
    expect(partes).toContain('domingo')
    expect(partes).toContain('19')
  })
})
