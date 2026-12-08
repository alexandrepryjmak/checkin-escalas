import { describe, it, expect } from 'vitest'
import { CARGA_GENERICA, lerCarga, opcoesNotificacao, urlDoApp } from '../src/shared/cargaAviso'

describe('lerCarga', () => {
  it('lê titulo, corpo e url', () => {
    const t = JSON.stringify({ titulo: 'Hora do check-in', corpo: 'Culto em Templo, às 19:00.', url: '/?item=1&acao=entrada' })
    expect(lerCarga(t)).toEqual({ titulo: 'Hora do check-in', corpo: 'Culto em Templo, às 19:00.', url: '/?item=1&acao=entrada', tag: '/?item=1&acao=entrada' })
  })
  it('lê a tag única por item e tipo; tag faltando, vazia ou longa demais vira a url', () => {
    const base = { titulo: 'a', corpo: 'b', url: '/?item=1' }
    expect(lerCarga(JSON.stringify({ ...base, tag: 'reforco:1' })).tag).toBe('reforco:1')
    expect(lerCarga(JSON.stringify({ ...base, tag: '' })).tag).toBe('/?item=1')
    expect(lerCarga(JSON.stringify({ ...base, tag: 3 })).tag).toBe('/?item=1')
    expect(lerCarga(JSON.stringify({ ...base, tag: 'x'.repeat(201) })).tag).toBe('/?item=1')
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

describe('opcoesNotificacao', () => {
  it('fica na tela até a pessoa tocar, vibra, avisa de novo com a mesma tag e leva a url', () => {
    const o = opcoesNotificacao({ titulo: 'a', corpo: 'Culto em Templo.', url: '/?item=1&acao=entrada', tag: 'entrada:1' })
    expect(o).toEqual({
      body: 'Culto em Templo.',
      icon: '/icons/icone-192.png',
      badge: '/icons/icone-192.png',
      tag: 'entrada:1',
      renotify: true,
      requireInteraction: true,
      vibrate: [200, 100, 200],
      data: { url: '/?item=1&acao=entrada' },
    })
  })
})
