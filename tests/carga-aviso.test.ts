import { describe, it, expect } from 'vitest'
import { CARGA_GENERICA, lerCarga, urlDoApp } from '../src/shared/cargaAviso'

describe('lerCarga', () => {
  it('lê titulo, corpo e url', () => {
    const t = JSON.stringify({ titulo: 'Hora do check-in', corpo: 'Culto em Templo, às 19:00.', url: '/?item=1&acao=entrada' })
    expect(lerCarga(t)).toEqual({ titulo: 'Hora do check-in', corpo: 'Culto em Templo, às 19:00.', url: '/?item=1&acao=entrada' })
  })
  it('sem carga ou malformada mostra a mensagem genérica', () => {
    expect(CARGA_GENERICA.corpo).toBe('Você tem uma escala agora. Abra o app.')
    for (const t of [null, undefined, '', 'não é json', '[]', '42', 'null', '{"titulo":"x"}', '{"titulo":1,"corpo":2}', '{"titulo":"","corpo":""}']) {
      expect(lerCarga(t)).toEqual(CARGA_GENERICA)
    }
  })
  it('url de outro site vira a raiz do app', () => {
    for (const url of ['https://exemplo.com/x', '//exemplo.com', 'javascript:alert(1)', '/\\exemplo.com', 7, undefined]) {
      expect(urlDoApp(url)).toBe('/')
    }
    expect(lerCarga('{"titulo":"a","corpo":"b","url":"https://x.com"}').url).toBe('/')
  })
})
