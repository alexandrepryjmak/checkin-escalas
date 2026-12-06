import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import type { Dados } from './dados'

// a igreja ativa é controlada pelo teste
let igrejaAtiva = 'igreja-a'
vi.mock('./sessao', () => ({ usarSessao: () => ({ vinculoAtivo: { igrejaId: igrejaAtiva } }) }))

import { ProvedorDados } from './dados'
import { usarTermo } from './termo'

;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let estado: ReturnType<typeof usarTermo>
function Sonda() {
  estado = usarTermo()
  return null
}

let raiz: Root
let recipiente: HTMLDivElement
let falhas: number
const termoAceito = vi.fn(async () => {
  if (falhas > 0) {
    falhas--
    throw new Error('sem rede')
  }
  return true
})
const dados = { termoAceito } as unknown as Dados

async function montar() {
  await act(async () => {
    raiz.render(createElement(ProvedorDados, { dados, children: createElement(Sonda) }))
  })
}

beforeEach(() => {
  igrejaAtiva = 'igreja-a'
  termoAceito.mockClear()
  recipiente = document.createElement('div')
  raiz = createRoot(recipiente)
})
afterEach(() => {
  act(() => raiz.unmount())
})

describe('usarTermo: falha ao ler o aceite', () => {
  it('mostra o erro de leitura e uma nova tentativa lê de novo e limpa o erro', async () => {
    falhas = 1
    await montar()
    expect(estado.aceito).toBeNull()
    expect(estado.erroLeitura).toBe('Não foi possível conferir o seu aceite do termo.')
    await act(async () => estado.tentarDeNovo())
    expect(termoAceito).toHaveBeenCalledTimes(2)
    expect(estado.erroLeitura).toBeNull()
    expect(estado.aceito).toBe(true)
  })

  it('trocar de igreja limpa o erro e lê o aceite da nova igreja', async () => {
    falhas = 1
    await montar()
    expect(estado.erroLeitura).not.toBeNull()
    igrejaAtiva = 'igreja-b'
    await montar()
    expect(termoAceito).toHaveBeenLastCalledWith('igreja-b')
    expect(estado.erroLeitura).toBeNull()
    expect(estado.aceito).toBe(true)
  })
})
