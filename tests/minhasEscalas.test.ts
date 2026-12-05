import { describe, it, expect } from 'vitest'
import { estadoDaEscala } from '../src/shared/minhasEscalas'
import { REGRAS_PADRAO } from '../src/shared/regras'
import type { SituacaoEntrada } from '../src/shared/tipos'

function h(hhmm: string): Date {
  const [hh, mm] = hhmm.split(':').map(Number)
  return new Date(Date.UTC(2026, 11, 6, hh + 3, mm))
}
const item = (entrada: SituacaoEntrada = 'aguardando') => ({ inicio: h('19:00'), fim: h('21:00'), entrada })

describe('estadoDaEscala', () => {
  it('antes da janela informa quando abre', () => {
    expect(estadoDaEscala(item(), REGRAS_PADRAO, h('18:00'))).toEqual({ tipo: 'antes', abre: h('18:30') })
  })
  it('janela aberta do primeiro ao último minuto', () => {
    expect(estadoDaEscala(item(), REGRAS_PADRAO, h('18:30'))).toEqual({ tipo: 'aberta' })
    expect(estadoDaEscala(item(), REGRAS_PADRAO, h('20:00'))).toEqual({ tipo: 'aberta' })
  })
  it('janela fechada sem entrada: sem resposta', () => {
    expect(estadoDaEscala(item(), REGRAS_PADRAO, h('20:01'))).toEqual({ tipo: 'sem_resposta' })
    expect(estadoDaEscala(item('sem_resposta'), REGRAS_PADRAO, h('19:00'))).toEqual({ tipo: 'sem_resposta' })
  })
  it('fora do local diz se ainda dá para tentar', () => {
    expect(estadoDaEscala(item('fora_do_local'), REGRAS_PADRAO, h('19:10'))).toEqual({ tipo: 'fora_do_local', janelaAberta: true })
    expect(estadoDaEscala(item('fora_do_local'), REGRAS_PADRAO, h('20:10'))).toEqual({ tipo: 'fora_do_local', janelaAberta: false })
  })
  it('presente e atrasado', () => {
    expect(estadoDaEscala(item('presente'), REGRAS_PADRAO, h('22:00'))).toEqual({ tipo: 'presente', atrasado: false })
    expect(estadoDaEscala(item('atrasado'), REGRAS_PADRAO, h('19:20'))).toEqual({ tipo: 'presente', atrasado: true })
  })
})
