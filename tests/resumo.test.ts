import { describe, it, expect } from 'vitest'
import { agruparPorMinisterio, presencaPorPessoa, resumir, situacaoEfetiva } from '../src/shared/resumo'
import { REGRAS_PADRAO } from '../src/shared/regras'
import type { SituacaoEntrada } from '../src/shared/tipos'

// Dia 06/12/2026, horário de São Paulo (UTC-3). Culto das 19h às 21h: janela fecha às 20h (início + 60 min).
function h(dia: number, hhmm: string): Date {
  const [hh, mm] = hhmm.split(':').map(Number)
  return new Date(Date.UTC(2026, 11, dia, hh + 3, mm))
}

const item = (nome: string, entrada: SituacaoEntrada, dia = 6) => ({
  vinculoId: `v-${nome}`, nome, inicio: h(dia, '19:00'), fim: h(dia, '21:00'), entrada,
})

describe('resumir', () => {
  it('conta cada situação do item', () => {
    const itens = [
      { entrada: 'presente' as const }, { entrada: 'presente' as const },
      { entrada: 'atrasado' as const },
      { entrada: 'fora_do_local' as const },
      { entrada: 'sem_resposta' as const }, { entrada: 'sem_resposta' as const }, { entrada: 'sem_resposta' as const },
      { entrada: 'aguardando' as const },
    ]
    expect(resumir(itens)).toEqual({ presentes: 2, atrasados: 1, foraDoLocal: 1, semResposta: 3, aguardando: 1 })
  })
  it('lista vazia zera tudo', () => {
    expect(resumir([])).toEqual({ presentes: 0, atrasados: 0, foraDoLocal: 0, semResposta: 0, aguardando: 0 })
  })
})

describe('situacaoEfetiva', () => {
  it('aguardando com a janela fechada vale sem resposta; antes disso continua aguardando', () => {
    const i = { inicio: h(6, '19:00'), fim: h(6, '21:00'), entrada: 'aguardando' as const }
    expect(situacaoEfetiva(i, REGRAS_PADRAO, h(6, '20:00'))).toBe('aguardando')
    expect(situacaoEfetiva(i, REGRAS_PADRAO, h(6, '20:01'))).toBe('sem_resposta')
  })
  it('a caminho (fora_do_local) com a janela fechada vale sem confirmação; com ela aberta continua a caminho', () => {
    const i = { inicio: h(6, '19:00'), fim: h(6, '21:00'), entrada: 'fora_do_local' as const }
    expect(situacaoEfetiva(i, REGRAS_PADRAO, h(6, '20:00'))).toBe('fora_do_local')
    expect(situacaoEfetiva(i, REGRAS_PADRAO, h(6, '20:01'))).toBe('sem_resposta')
  })
  it('as demais situações não mudam com o relógio', () => {
    for (const e of ['presente', 'atrasado', 'sem_resposta'] as const) {
      expect(situacaoEfetiva({ inicio: h(6, '19:00'), fim: h(6, '21:00'), entrada: e }, REGRAS_PADRAO, h(7, '10:00'))).toBe(e)
    }
  })
})

describe('presencaPorPessoa', () => {
  const de = h(1, '00:00')
  const ate = h(30, '23:59')
  const depois = h(10, '12:00')

  it('seis itens de três pessoas cobrindo todas as situações, ordenados pelo nome', () => {
    const itens = [
      item('Diego', 'presente', 6),
      item('Diego', 'atrasado', 13),
      item('Diego', 'sem_resposta', 20),
      item('Bruno', 'presente', 6),
      item('Ágata', 'fora_do_local', 6),
      item('Ágata', 'aguardando', 27),
    ]
    const r = presencaPorPessoa(itens, de, ate, { agora: h(14, '12:00') })
    expect(r.map((p) => p.nome)).toEqual(['Ágata', 'Bruno', 'Diego'])
    expect(r.find((p) => p.nome === 'Diego')).toEqual({ vinculoId: 'v-Diego', nome: 'Diego', escalas: 3, presentes: 1, atrasados: 1, semConfirmacao: 1 })
    expect(r.find((p) => p.nome === 'Bruno')).toEqual({ vinculoId: 'v-Bruno', nome: 'Bruno', escalas: 1, presentes: 1, atrasados: 0, semConfirmacao: 0 })
    // fora do local de uma janela já fechada fica sem confirmação; o aguardando do dia 27 ainda não conta
    expect(r.find((p) => p.nome === 'Ágata')).toEqual({ vinculoId: 'v-Ágata', nome: 'Ágata', escalas: 1, presentes: 0, atrasados: 0, semConfirmacao: 1 })
  })

  it('só entram itens cujo início está dentro do período, extremos incluídos', () => {
    const itens = [item('Bia', 'presente', 5), item('Bia', 'presente', 6), item('Bia', 'presente', 7), item('Bia', 'presente', 8)]
    const r = presencaPorPessoa(itens, h(6, '19:00'), h(7, '19:00'), { agora: depois })
    expect(r).toHaveLength(1)
    expect(r[0].escalas).toBe(2)
  })

  it('fora do local ainda dentro da janela aberta não fica sem confirmação', () => {
    const i = [item('Caio', 'fora_do_local')]
    const aberta = presencaPorPessoa(i, de, ate, { agora: h(6, '19:30') })[0]
    expect(aberta).toMatchObject({ escalas: 1, semConfirmacao: 0, presentes: 0 })
    const fechada = presencaPorPessoa(i, de, ate, { agora: h(6, '20:01') })[0]
    expect(fechada).toMatchObject({ escalas: 1, semConfirmacao: 1 })
  })

  it('aguardando com janela aberta não conta nas escalas; com a janela fechada fica sem confirmação', () => {
    const i = [item('Dani', 'aguardando')]
    expect(presencaPorPessoa(i, de, ate, { agora: h(6, '18:00') })[0]).toMatchObject({ escalas: 0, semConfirmacao: 0 })
    expect(presencaPorPessoa(i, de, ate, { agora: h(6, '19:30') })[0]).toMatchObject({ escalas: 0, semConfirmacao: 0 })
    expect(presencaPorPessoa(i, de, ate, { agora: h(6, '20:01') })[0]).toMatchObject({ escalas: 1, semConfirmacao: 1 })
  })

  it('sem_resposta é sempre sem confirmação', () => {
    expect(presencaPorPessoa([item('Eva', 'sem_resposta')], de, ate, { agora: h(6, '19:00') })[0]).toMatchObject({ escalas: 1, semConfirmacao: 1 })
  })

  it('devolve só números por pessoa, sem percentual', () => {
    const itens = [item('Fê', 'presente', 6), item('Fê', 'atrasado', 7), item('Fê', 'sem_resposta', 8)]
    const [fe] = presencaPorPessoa(itens, de, ate, { agora: depois })
    expect(fe).toEqual({ vinculoId: fe.vinculoId, nome: 'Fê', escalas: 3, presentes: 1, atrasados: 1, semConfirmacao: 1 })
    expect(Object.keys(fe)).not.toContain('percentual')
  })

  it('ordena pelo nome em português, ignorando maiúsculas e acentos do início', () => {
    const itens = [item('Zeca', 'presente'), item('árica', 'presente'), item('Bia', 'presente'), item('Ana', 'presente')]
    expect(presencaPorPessoa(itens, de, ate, { agora: depois }).map((p) => p.nome)).toEqual(['Ana', 'árica', 'Bia', 'Zeca'])
  })

  it('sem itens devolve lista vazia', () => {
    expect(presencaPorPessoa([], de, ate, { agora: depois })).toEqual([])
  })
})

describe('agruparPorMinisterio', () => {
  const itens = [
    { id: 1, ministerioId: 'm-recepcao' },
    { id: 2, ministerioId: 'm-louvor' },
    { id: 3, ministerioId: 'm-recepcao' },
  ]
  it('agrupa mantendo a ordem dos itens dentro de cada ministério', () => {
    const g = agruparPorMinisterio(itens)
    expect(g.map((x) => x.ministerioId)).toEqual(['m-recepcao', 'm-louvor'])
    expect(g[0].itens.map((i) => i.id)).toEqual([1, 3])
  })
  it('ordena os grupos pelo nome do ministério quando o nome é informado', () => {
    const nomes: Record<string, string> = { 'm-recepcao': 'Recepção', 'm-louvor': 'Louvor' }
    expect(agruparPorMinisterio(itens, (id) => nomes[id]).map((x) => x.ministerioId)).toEqual(['m-louvor', 'm-recepcao'])
  })
})
