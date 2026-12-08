import { describe, it, expect } from 'vitest'
import { ErroAvisoTeste, mensagemAguarde } from './avisoTesteApi'

describe('mensagemAguarde', () => {
  it('pede para esperar, no singular e no plural', () => {
    expect(mensagemAguarde(1)).toBe('Aguarde 1 segundo para enviar outro aviso de teste.')
    expect(mensagemAguarde(20)).toBe('Aguarde 20 segundos para enviar outro aviso de teste.')
  })
  it('o erro leva a mensagem pronta para a tela', () => {
    const e = new ErroAvisoTeste(mensagemAguarde(5))
    expect(e).toBeInstanceOf(Error)
    expect(e.message).toBe('Aguarde 5 segundos para enviar outro aviso de teste.')
  })
})
