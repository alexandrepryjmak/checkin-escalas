import { describe, expect, it } from 'vitest'
import {
  agrupar, aplicarFiltros, baldesDoPeriodo, calcularIndicadores, categoria, filtrarTotais, FILTROS_VAZIOS, granularidade,
  inicioDaSemana, mesesSoComTotais, percentual, periodoDoAtalho, rotuloDoBalde, rotuloPercentual, serieEvolucao,
  type ContextoFiltros, type ItemIndicador, type TotalMensal,
} from './indicadores'
import { REGRAS_PADRAO } from './regras'
import type { SituacaoEntrada } from './tipos'

const FUSO = 'America/Sao_Paulo'
const AGORA = new Date('2026-12-08T15:00:00Z') // 12h em São Paulo
const H = 3600_000

function item(entrada: SituacaoEntrada, inicio: Date, extra: Partial<ItemIndicador> = {}): ItemIndicador {
  return {
    inicio, fim: new Date(inicio.getTime() + 2 * H), entrada,
    vinculoId: 'v1', ministerioId: 'm-louvor', eventoId: 'e1', localId: 'l1', funcaoId: null, tipoEscalaId: null, ...extra,
  }
}
const passado = (dias: number) => new Date(AGORA.getTime() - dias * 24 * H)

describe('categoria', () => {
  it('início no futuro: a acontecer, mesmo com chegada já confirmada', () => {
    expect(categoria(item('presente', new Date(AGORA.getTime() + 10 * 60_000)), REGRAS_PADRAO, AGORA)).toBe('a_acontecer')
  })
  it('cada situação gravada', () => {
    expect(categoria(item('presente', passado(1)), REGRAS_PADRAO, AGORA)).toBe('no_horario')
    expect(categoria(item('atrasado', passado(1)), REGRAS_PADRAO, AGORA)).toBe('depois_do_inicio')
    expect(categoria(item('fora_do_local', passado(1)), REGRAS_PADRAO, AGORA)).toBe('fora_do_local')
    expect(categoria(item('sem_resposta', passado(1)), REGRAS_PADRAO, AGORA)).toBe('sem_confirmacao')
  })
  it('aguardando: em andamento com a janela aberta, sem confirmação depois que ela fecha', () => {
    expect(categoria(item('aguardando', new Date(AGORA.getTime() - 10 * 60_000)), REGRAS_PADRAO, AGORA)).toBe('em_andamento')
    expect(categoria(item('aguardando', new Date(AGORA.getTime() - 2 * H)), REGRAS_PADRAO, AGORA)).toBe('sem_confirmacao')
  })
  it('início exatamente agora já conta', () => {
    expect(categoria(item('aguardando', AGORA), REGRAS_PADRAO, AGORA)).toBe('em_andamento')
  })
})

describe('calcularIndicadores e percentual', () => {
  it('soma por categoria e deixa os futuros só em A acontecer', () => {
    const ind = calcularIndicadores(
      [item('presente', passado(1)), item('presente', passado(2)), item('atrasado', passado(3)), item('fora_do_local', passado(4)),
        item('sem_resposta', passado(5)), item('aguardando', new Date(AGORA.getTime() + H)), item('aguardando', new Date(AGORA.getTime() + 48 * H))],
      REGRAS_PADRAO, AGORA,
    )
    expect(ind).toEqual({ escalados: 5, noHorario: 2, depoisDoInicio: 1, foraDoLocal: 1, semConfirmacao: 1, emAndamento: 0, aAcontecer: 2 })
    expect(percentual(ind.noHorario, ind.escalados)).toBe(40)
  })
  it('período vazio: tudo zero e percentual sem dados, sem divisão por zero', () => {
    const ind = calcularIndicadores([], REGRAS_PADRAO, AGORA)
    expect(ind.escalados).toBe(0)
    expect(percentual(ind.noHorario, ind.escalados)).toBeNull()
    expect(rotuloPercentual(percentual(0, 0))).toBe('sem dados')
  })
  it('só escalas futuras: escalados zero, A acontecer conta, percentual sem dados', () => {
    const ind = calcularIndicadores([item('aguardando', new Date(AGORA.getTime() + H))], REGRAS_PADRAO, AGORA)
    expect(ind).toMatchObject({ escalados: 0, aAcontecer: 1 })
    expect(rotuloPercentual(percentual(ind.noHorario, ind.escalados))).toBe('sem dados')
  })
  it('arredonda sem casas', () => {
    expect(percentual(1, 3)).toBe(33)
    expect(percentual(2, 3)).toBe(67)
    expect(rotuloPercentual(percentual(1, 8))).toBe('13%')
  })
})

const ctx: ContextoFiltros = {
  unidades: [
    { id: 'u-centro', nivelId: 'n1', paiId: null, nome: 'Campus Centro' },
    { id: 'u-culto', nivelId: 'n2', paiId: 'u-centro', nome: 'Culto' },
    { id: 'u-musica', nivelId: 'n3', paiId: 'u-culto', nome: 'Música' },
    { id: 'u-acolhimento', nivelId: 'n2', paiId: 'u-centro', nome: 'Acolhimento' },
  ],
  ministerios: [
    { id: 'm-louvor', nome: 'Louvor', unidadeId: 'u-musica' },
    { id: 'm-recepcao', nome: 'Recepção', unidadeId: 'u-acolhimento' },
    { id: 'm-kids', nome: 'Kids', unidadeId: null },
  ],
  eventos: [{ id: 'e1', tipoEventoId: 't-domingo' }, { id: 'e2', tipoEventoId: null }],
  tiposEvento: [{ id: 't-domingo', nome: 'Culto de domingo' }],
  tiposEscala: [{ id: 'te-regular', nome: 'Regular' }],
  locais: [{ id: 'l1', nome: 'Templo' }, { id: 'l2', nome: 'Sala' }],
  funcoes: [{ id: 'f-vocal', nome: 'Vocal', ministerioId: 'm-louvor' }],
}

describe('aplicarFiltros', () => {
  const itens = [
    item('presente', passado(1), { ministerioId: 'm-louvor', funcaoId: 'f-vocal', tipoEscalaId: 'te-regular' }),
    item('presente', passado(1), { ministerioId: 'm-recepcao', eventoId: 'e2', localId: 'l2' }),
    item('presente', passado(1), { ministerioId: 'm-kids' }),
  ]
  it('sem filtro passa tudo', () => expect(aplicarFiltros(itens, FILTROS_VAZIOS, ctx)).toHaveLength(3))
  it('unidade inclui os ministérios de todos os níveis abaixo', () => {
    expect(aplicarFiltros(itens, { ...FILTROS_VAZIOS, unidadeId: 'u-centro' }, ctx).map((i) => i.ministerioId)).toEqual(['m-louvor', 'm-recepcao'])
    expect(aplicarFiltros(itens, { ...FILTROS_VAZIOS, unidadeId: 'u-culto' }, ctx).map((i) => i.ministerioId)).toEqual(['m-louvor'])
  })
  it('unidade e ministério de outra unidade: nada', () => {
    expect(aplicarFiltros(itens, { ...FILTROS_VAZIOS, unidadeId: 'u-culto', ministerioId: 'm-recepcao' }, ctx)).toHaveLength(0)
  })
  it('tipo de evento, tipo de escala, local e função', () => {
    expect(aplicarFiltros(itens, { ...FILTROS_VAZIOS, tipoEventoId: 't-domingo' }, ctx)).toHaveLength(2)
    expect(aplicarFiltros(itens, { ...FILTROS_VAZIOS, tipoEscalaId: 'te-regular' }, ctx)).toHaveLength(1)
    expect(aplicarFiltros(itens, { ...FILTROS_VAZIOS, localId: 'l2' }, ctx)).toHaveLength(1)
    expect(aplicarFiltros(itens, { ...FILTROS_VAZIOS, funcaoId: 'f-vocal' }, ctx)).toHaveLength(1)
  })
})

const total = (mes: string, extra: Partial<TotalMensal> = {}): TotalMensal => ({
  mes, ministerioId: 'm-louvor', ministerioNome: 'Louvor', tipoEventoNome: 'Culto de domingo', tipoEscalaNome: null, localNome: 'Templo', funcaoNome: 'Vocal',
  escalados: 10, noHorario: 7, depoisDoInicio: 1, foraDoLocal: 1, semConfirmacao: 1, ...extra,
})

describe('filtrarTotais', () => {
  const totais = [total('2025-12-01'), total('2025-12-01', { ministerioId: 'm-recepcao', ministerioNome: 'Recepção', localNome: 'Sala', funcaoNome: null }), total('2025-12-01', { ministerioId: null, ministerioNome: 'Ministério apagado' })]
  it('unidade e ministério pelo id; o ministério apagado só aparece sem esses filtros', () => {
    expect(filtrarTotais(totais, FILTROS_VAZIOS, ctx)).toHaveLength(3)
    expect(filtrarTotais(totais, { ...FILTROS_VAZIOS, unidadeId: 'u-culto' }, ctx)).toHaveLength(1)
    expect(filtrarTotais(totais, { ...FILTROS_VAZIOS, ministerioId: 'm-recepcao' }, ctx)).toHaveLength(1)
  })
  it('tipos, local e função pelo nome, sem diferenciar caixa', () => {
    expect(filtrarTotais(totais, { ...FILTROS_VAZIOS, localId: 'l2' }, ctx)).toHaveLength(1)
    // Vocal do Louvor: o total de Vocal de outro ministério (o apagado) não entra
    expect(filtrarTotais(totais, { ...FILTROS_VAZIOS, funcaoId: 'f-vocal' }, ctx)).toHaveLength(1)
    expect(filtrarTotais(totais, { ...FILTROS_VAZIOS, tipoEventoId: 't-domingo' }, ctx)).toHaveLength(3)
    expect(filtrarTotais([total('2025-12-01', { tipoEventoNome: 'CULTO DE DOMINGO ' })], { ...FILTROS_VAZIOS, tipoEventoId: 't-domingo' }, ctx)).toHaveLength(1)
    expect(filtrarTotais(totais, { ...FILTROS_VAZIOS, tipoEscalaId: 'te-regular' }, ctx)).toHaveLength(0)
  })
})

describe('agrupar', () => {
  it('um grupo por chave, com os indicadores, mais escalados primeiro e nome no empate', () => {
    const itens = [
      item('presente', passado(1), { ministerioId: 'm-recepcao' }),
      item('presente', passado(1), { ministerioId: 'm-louvor' }),
      item('atrasado', passado(2), { ministerioId: 'm-louvor' }),
      item('aguardando', new Date(AGORA.getTime() + H), { ministerioId: 'm-kids' }),
    ]
    const nomes: Record<string, string> = { 'm-louvor': 'Louvor', 'm-recepcao': 'Recepção', 'm-kids': 'Kids' }
    const g = agrupar(itens, (i) => i.ministerioId, (k) => nomes[k], REGRAS_PADRAO, AGORA)
    expect(g.map((x) => x.rotulo)).toEqual(['Louvor', 'Recepção', 'Kids'])
    expect(g[0].ind).toMatchObject({ escalados: 2, noHorario: 1, depoisDoInicio: 1 })
    expect(g[2].ind).toMatchObject({ escalados: 0, aAcontecer: 1 })
  })
  it('sem itens, sem grupos', () => expect(agrupar([], () => 'x', () => 'x', REGRAS_PADRAO, AGORA)).toEqual([]))
})

describe('semana ou mês', () => {
  it('até 92 dias é por semana, acima é por mês', () => {
    expect(granularidade('2026-09-08', '2026-12-08')).toBe('semana') // 92 dias
    expect(granularidade('2026-09-07', '2026-12-08')).toBe('mes') // 93 dias
    expect(granularidade('2026-12-08', '2026-12-08')).toBe('semana')
  })
  it('semana começa na segunda-feira', () => {
    expect(inicioDaSemana('2026-12-08')).toBe('2026-12-07') // terça
    expect(inicioDaSemana('2026-12-13')).toBe('2026-12-07') // domingo
    expect(inicioDaSemana('2026-12-07')).toBe('2026-12-07')
    expect(inicioDaSemana('2027-01-01')).toBe('2026-12-28')
  })
  it('baldes cobrem o período inteiro, inclusive vazios, e viram o ano', () => {
    expect(baldesDoPeriodo('2026-11-15', '2027-02-02', 'mes')).toEqual(['2026-11-01', '2026-12-01', '2027-01-01', '2027-02-01'])
    expect(baldesDoPeriodo('2026-12-01', '2026-12-20', 'semana')).toEqual(['2026-11-30', '2026-12-07', '2026-12-14'])
    expect(rotuloDoBalde('2026-12-07', 'semana')).toBe('07/12')
    expect(rotuloDoBalde('2027-01-01', 'mes')).toBe('jan/27')
  })
})

describe('serieEvolucao', () => {
  it('por semana, no fuso da igreja: domingo 22h em São Paulo é segunda em UTC, mas fica na semana do domingo', () => {
    const domingoNoite = new Date('2026-12-07T01:00:00Z') // domingo 06/12, 22h em São Paulo
    const s = serieEvolucao([item('presente', domingoNoite)], [], { de: '2026-11-30', ate: '2026-12-08' }, FUSO, REGRAS_PADRAO, AGORA)
    expect(s.granularidade).toBe('semana')
    expect(s.baldes.map((b) => [b.chave, b.ind.escalados])).toEqual([['2026-11-30', 1], ['2026-12-07', 0]])
  })
  it('com totais, vai por mês e soma os totais aos vivos', () => {
    const s = serieEvolucao([item('presente', new Date('2026-12-01T15:00:00Z'))], [total('2026-11-01'), total('2026-12-01')], { de: '2026-11-01', ate: '2026-12-08' }, FUSO, REGRAS_PADRAO, AGORA)
    expect(s.granularidade).toBe('mes')
    expect(s.baldes.map((b) => [b.chave, b.ind.escalados, b.ind.noHorario, b.comTotais])).toEqual([['2026-11-01', 10, 7, true], ['2026-12-01', 11, 8, true]])
  })
  it('período vazio: baldes zerados', () => {
    const s = serieEvolucao([], [], { de: '2026-01-01', ate: '2026-12-31' }, FUSO, REGRAS_PADRAO, AGORA)
    expect(s.baldes).toHaveLength(12)
    expect(s.baldes.every((b) => b.ind.escalados === 0)).toBe(true)
  })
  it('meses só com totais', () => {
    expect(mesesSoComTotais([item('presente', new Date('2026-12-01T15:00:00Z'))], [total('2026-11-01'), total('2026-12-01'), total('2026-10-01')], FUSO)).toEqual(['2026-10-01', '2026-11-01'])
  })
})

describe('periodoDoAtalho', () => {
  it('mês atual, mês passado, ano atual e últimos 12 meses', () => {
    expect(periodoDoAtalho('mes_atual', '2026-12-08')).toEqual({ de: '2026-12-01', ate: '2026-12-31' })
    expect(periodoDoAtalho('mes_passado', '2026-12-08')).toEqual({ de: '2026-11-01', ate: '2026-11-30' })
    expect(periodoDoAtalho('mes_passado', '2027-01-15')).toEqual({ de: '2026-12-01', ate: '2026-12-31' })
    expect(periodoDoAtalho('mes_atual', '2028-02-10')).toEqual({ de: '2028-02-01', ate: '2028-02-29' })
    expect(periodoDoAtalho('ano_atual', '2026-12-08')).toEqual({ de: '2026-01-01', ate: '2026-12-31' })
    expect(periodoDoAtalho('ultimos_12_meses', '2026-12-08')).toEqual({ de: '2026-01-01', ate: '2026-12-08' })
    expect(periodoDoAtalho('ultimos_12_meses', '2027-03-31')).toEqual({ de: '2026-04-01', ate: '2027-03-31' })
  })
})
