import { describe, expect, it } from 'vitest'
import { erroDeLoginNoEndereco, semErroDeLogin } from './erroLogin'

const BASE = 'https://app.exemplo.com/'

describe('erroDeLoginNoEndereco', () => {
  it('sem erro no endereço devolve null', () => {
    expect(erroDeLoginNoEndereco(BASE)).toBeNull()
    expect(erroDeLoginNoEndereco(`${BASE}?item=abc&acao=entrada`)).toBeNull()
  })

  it('lê o motivo da busca', () => {
    const m = erroDeLoginNoEndereco(`${BASE}?error=server_error&error_code=unexpected_failure&error_description=Unable+to+exchange+external+code`)
    expect(m).toContain('Não foi possível entrar com o Google')
    expect(m).toContain('Unable to exchange external code')
  })

  it('lê o motivo do fragmento', () => {
    const m = erroDeLoginNoEndereco(`${BASE}#error=server_error&error_description=Falha+qualquer`)
    expect(m).toContain('Falha qualquer')
  })

  it('cancelamento tem mensagem própria', () => {
    expect(erroDeLoginNoEndereco(`${BASE}?error=access_denied&error_description=x`)).toContain('Você cancelou')
  })

  it('endereço inválido devolve null', () => {
    expect(erroDeLoginNoEndereco('não é endereço')).toBeNull()
  })
})

describe('semErroDeLogin', () => {
  it('tira os campos de erro e mantém o resto', () => {
    expect(semErroDeLogin(`${BASE}minhas-escalas?item=abc&error=server_error&error_description=x#error=server_error`)).toBe('/minhas-escalas?item=abc')
  })

  it('não mexe em fragmento que não é de erro', () => {
    expect(semErroDeLogin(`${BASE}#secao`)).toBe('/#secao')
  })
})
