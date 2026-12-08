import { describe, expect, it } from 'vitest'
import { FILTROS_VAZIOS, type ItemIndicador, type TotalMensal } from './indicadores'
import { REGRAS_PADRAO } from './regras'
import {
  cartoesIndicadores, descreverFiltros, graficosDoPainel, graficoVazio, MAX_BARRAS, mesesDoPeriodo, montarRelatorio, RELATORIOS,
  tabelaDoGrafico, textoCelula, type BaseRelatorio, type ItemRelatorio, type Nomes,
} from './relatorios'
import type { SituacaoEntrada } from './tipos'

const FUSO = 'America/Sao_Paulo'
const AGORA = new Date('2026-12-08T15:00:00Z')
const H = 3600_000
const PALAVRAS_PROIBIDAS = /atras|falta|ausente|fora do local|sem resposta|check-?in/i

const nomes: Nomes = {
  eventos: [{ id: 'e1', nome: 'Culto da manhã', tipoEventoId: 'te-dom' }, { id: 'e2', nome: 'Ação & Oração "Especial"', tipoEventoId: null }],
  locais: [{ id: 'l1', nome: 'Templo principal' }, { id: 'l2', nome: 'Sala de ensaio' }],
  ministerios: [{ id: 'm1', nome: 'Louvor', unidadeId: 'u3' }, { id: 'm2', nome: 'Recepção', unidadeId: null }],
  unidades: [
    { id: 'u1', nivelId: 'n1', paiId: null, nome: 'Campus Centro' },
    { id: 'u2', nivelId: 'n2', paiId: 'u1', nome: 'Culto' },
    { id: 'u3', nivelId: 'n3', paiId: 'u2', nome: 'Música' },
  ],
  pessoas: [{ id: 'p1', nome: 'Íris Gonçalves' }, { id: 'p2', nome: 'Ana Souza' }, { id: 'p3', nome: 'João Pereira' }],
  funcoes: [{ id: 'f1', nome: 'Vocal', ministerioId: 'm1' }],
  tiposEvento: [{ id: 'te-dom', nome: 'Culto de domingo' }],
  tiposEscala: [{ id: 'ts-reg', nome: 'Regular' }],
}

function item(entrada: SituacaoEntrada, inicio: string, extra: Partial<ItemRelatorio> = {}): ItemRelatorio {
  const i = new Date(inicio)
  return {
    inicio: i, fim: new Date(i.getTime() + 2 * H), entrada, vinculoId: 'p1', ministerioId: 'm1', eventoId: 'e1', localId: 'l1',
    funcaoId: null, tipoEscalaId: null, saida: 'aguardando', entradaEm: null, distanciaM: null, ...extra,
  } as ItemIndicador & ItemRelatorio
}

const base = (itens: ItemRelatorio[], totais: TotalMensal[] = [], periodo = { de: '2026-11-01', ate: '2026-12-31' }): BaseRelatorio => ({
  fuso: FUSO, regras: REGRAS_PADRAO, agora: AGORA, periodo, itens, totais, nomes,
})

const itensExemplo = [
  item('presente', '2026-12-06T12:00:00Z', { vinculoId: 'p1', funcaoId: 'f1', tipoEscalaId: 'ts-reg', entradaEm: new Date('2026-12-06T11:50:00Z'), saida: 'confirmada' }),
  item('atrasado', '2026-12-06T12:00:00Z', { vinculoId: 'p2', entradaEm: new Date('2026-12-06T12:20:00Z') }),
  item('fora_do_local', '2026-12-06T12:00:00Z', { vinculoId: 'p3', distanciaM: 2400, ministerioId: 'm2', localId: 'l2', eventoId: 'e2' }),
  item('sem_resposta', '2026-11-29T12:00:00Z', { vinculoId: 'p1' }),
  item('aguardando', '2026-12-13T12:00:00Z', { vinculoId: 'p2' }),
]

describe('relatório de chegada', () => {
  it('uma linha por pessoa já escalada, com situação, hora da chegada, distância aproximada e saída; futuras ficam fora', () => {
    const t = montarRelatorio('chegada', base(itensExemplo))
    expect(t.colunas).toEqual(['Data', 'Horário', 'Evento', 'Local', 'Ministério', 'Função', 'Pessoa', 'Chegada', 'Hora da chegada', 'Distância aproximada', 'Saída'])
    expect(t.linhas).toHaveLength(4)
    expect(t.linhas[0]).toEqual(['29/11/2026', '09:00 às 11:00', 'Culto da manhã', 'Templo principal', 'Louvor', '', 'Íris Gonçalves', 'Sem confirmação', '', '', ''])
    // mesmo horário: pelo nome do evento; no mesmo culto, no horário antes de depois do início
    expect(t.linhas[1].slice(2, 4)).toEqual(['Ação & Oração "Especial"', 'Sala de ensaio'])
    expect(t.linhas[1].slice(6, 10)).toEqual(['João Pereira', 'Longe do local', '', 'A cerca de 2,4 km do local'])
    expect(t.linhas[2].slice(6)).toEqual(['Íris Gonçalves', 'No horário', '08:50', '', 'Saída confirmada'])
    expect(t.linhas[3].slice(6)).toEqual(['Ana Souza', 'Depois do início', '09:20', '', 'Ainda no local'])
  })
  it('distância nula (perfil sem permissão) não aparece', () => {
    const t = montarRelatorio('chegada', base([item('fora_do_local', '2026-12-06T12:00:00Z', { distanciaM: null })]))
    expect(t.linhas[0][9]).toBe('')
  })
})

describe('relatório de volume', () => {
  it('por mês e por ano, com pessoas distintas e os futuros em A acontecer', () => {
    const t = montarRelatorio('volume', base(itensExemplo))
    expect(t.colunas).toEqual(['Período', 'Escalas', 'Pessoas escaladas', 'No horário', 'Depois do início', 'Longe do local', 'Sem confirmação', 'A acontecer'])
    expect(t.linhas.map((l) => l.map(textoCelula))).toEqual([
      ['nov/2026', '1', '1', '0 (0%)', '0 (0%)', '0 (0%)', '1 (100%)', '0'],
      ['dez/2026', '3', '3', '1 (33%)', '1 (33%)', '1 (33%)', '0 (0%)', '1'],
      ['Total de 2026', '4', '3', '1 (25%)', '1 (25%)', '1 (25%)', '1 (25%)', '1'],
    ])
  })
  it('meses com totais guardados somam e não têm detalhe por pessoa', () => {
    const totais: TotalMensal[] = [{ mes: '2026-11-01', ministerioId: 'm1', ministerioNome: 'Louvor', tipoEventoNome: null, tipoEscalaNome: null, localNome: 'Templo principal', funcaoNome: null, escalados: 9, noHorario: 6, depoisDoInicio: 1, foraDoLocal: 1, semConfirmacao: 1 }]
    const t = montarRelatorio('volume', base(itensExemplo, totais))
    expect(t.linhas[0].map(textoCelula)).toEqual(['nov/2026', '10', 'sem detalhe', '6 (60%)', '1 (10%)', '1 (10%)', '2 (20%)', '0'])
    expect(t.nota).toContain('detalhe por pessoa')
  })
  it('período vazio: meses zerados com percentual sem dados', () => {
    const t = montarRelatorio('volume', base([], [], { de: '2026-12-01', ate: '2026-12-31' }))
    expect(t.linhas.map((l) => l.map(textoCelula))).toEqual([['dez/2026', '0', '0', '0 (sem dados)', '0 (sem dados)', '0 (sem dados)', '0 (sem dados)', '0']])
  })
  it('meses do período atravessam o ano', () => expect(mesesDoPeriodo({ de: '2025-11-20', ate: '2026-02-01' })).toEqual(['2025-11-01', '2025-12-01', '2026-01-01', '2026-02-01']))
})

describe('relatórios por dimensão', () => {
  const b = base(itensExemplo)
  it('por tipo de evento e por tipo de escala, com "sem tipo"', () => {
    expect(montarRelatorio('tipo_evento', b).linhas.map((l) => [l[0], l[1]])).toEqual([['Culto de domingo', 3], ['Sem tipo de evento', 1]])
    expect(montarRelatorio('tipo_escala', b).linhas.map((l) => [l[0], l[1]])).toEqual([['Sem tipo de escala', 3], ['Regular', 1]])
  })
  it('por ministério com a unidade acima', () => {
    const t = montarRelatorio('ministerio', b)
    expect(t.colunas.slice(0, 3)).toEqual(['Unidade', 'Ministério', 'Escalados'])
    expect(t.linhas.map((l) => l.slice(0, 3))).toEqual([['Campus Centro / Culto / Música', 'Louvor', 3], ['Sem unidade', 'Recepção', 1]])
  })
  it('por função, com o ministério ao lado do nome', () => {
    expect(montarRelatorio('funcao', b).linhas.map((l) => l[0])).toEqual(['Sem função', 'Vocal (Louvor)'])
  })
  it('por local: chegadas confirmadas no local e toques longe do local', () => {
    const t = montarRelatorio('local', b)
    expect(t.linhas.map((l) => l.map(textoCelula))).toEqual([
      ['Templo principal', '3', '2 (67%)', '0 (0%)', '1 (33%)', '1'],
      ['Sala de ensaio', '1', '0 (0%)', '1 (100%)', '0 (0%)', '0'],
    ])
  })
  it('por pessoa, em ordem alfabética, com percentual em tudo', () => {
    const t = montarRelatorio('pessoa', b)
    expect(t.colunas).toEqual(['Pessoa', 'Escalas', 'No horário', 'Depois do início', 'Longe do local', 'Sem confirmação', 'A acontecer'])
    expect(t.linhas.map((l) => l.map(textoCelula))).toEqual([
      ['Ana Souza', '1', '0 (0%)', '1 (100%)', '0 (0%)', '0 (0%)', '1'],
      ['Íris Gonçalves', '2', '1 (50%)', '0 (0%)', '0 (0%)', '1 (50%)', '0'],
      ['João Pereira', '1', '0 (0%)', '0 (0%)', '1 (100%)', '0 (0%)', '0'],
    ])
  })
  it('nenhum título, coluna ou célula usa as palavras proibidas', () => {
    for (const r of RELATORIOS) {
      const t = montarRelatorio(r.id, b)
      const texto = [t.titulo, t.nota ?? '', ...t.colunas, ...t.linhas.flat().map(textoCelula)].join('\n')
      expect(texto.match(PALAVRAS_PROIBIDAS)?.[0] ?? null, r.id).toBeNull()
    }
  })
  it('com só escalas futuras, os relatórios saem legíveis e sem divisão por zero', () => {
    const so = base([item('aguardando', '2026-12-20T12:00:00Z')])
    for (const r of RELATORIOS) {
      const texto = montarRelatorio(r.id, so).linhas.flat().map(textoCelula).join(' ')
      expect(texto).not.toMatch(/NaN|Infinity|undefined|null/)
    }
    expect(montarRelatorio('chegada', so).linhas).toHaveLength(0)
    expect(montarRelatorio('pessoa', so).linhas.map((l) => l.map(textoCelula))).toEqual([['Íris Gonçalves', '0', '0 (sem dados)', '0 (sem dados)', '0 (sem dados)', '0 (sem dados)', '1']])
  })
})

describe('cartões e gráficos', () => {
  it('cartões com número e percentual; Em andamento só quando houver', () => {
    const c = cartoesIndicadores({ escalados: 4, noHorario: 3, depoisDoInicio: 1, foraDoLocal: 0, semConfirmacao: 0, emAndamento: 0, aAcontecer: 2 })
    expect(c.map((x) => [x.rotulo, x.valor, x.percentual])).toEqual([
      ['Escalados', 4, undefined], ['No horário', 3, 75], ['Depois do início', 1, 25], ['Longe do local', 0, 0], ['Sem confirmação', 0, 0], ['A acontecer', 2, undefined],
    ])
    expect(cartoesIndicadores({ escalados: 1, noHorario: 0, depoisDoInicio: 0, foraDoLocal: 0, semConfirmacao: 0, emAndamento: 1, aAcontecer: 0 }).map((x) => x.rotulo)).toContain('Em andamento')
  })
  it('seis gráficos: evolução em linha e cinco em barras empilhadas por situação', () => {
    const g = graficosDoPainel(base(itensExemplo))
    expect(g.map((x) => [x.id, x.tipo])).toEqual([['evolucao', 'linha'], ['ministerio', 'barras'], ['tipo_evento', 'barras'], ['tipo_escala', 'barras'], ['funcao', 'barras'], ['local', 'barras']])
    expect(g[0].titulo).toBe('Evolução por semana') // 61 dias
    expect(g[1].categorias).toEqual(['Louvor', 'Recepção'])
    expect(g[1].series.map((s) => s.nome)).toEqual(['No horário', 'Depois do início', 'Longe do local', 'Sem confirmação'])
    expect(tabelaDoGrafico(g[1]).linhas).toEqual([['Louvor', 1, 1, 0, 1, 3], ['Recepção', 0, 0, 1, 0, 1]])
  })
  it('mais grupos que o limite juntam o resto em Outros', () => {
    const muitos = Array.from({ length: MAX_BARRAS + 3 }, (_, k) => item('presente', '2026-12-06T12:00:00Z', { localId: `l${k}` }))
    const g = graficosDoPainel(base(muitos)).find((x) => x.id === 'local')!
    expect(g.categorias).toHaveLength(MAX_BARRAS)
    expect(g.categorias.at(-1)).toBe('Outros')
    expect(g.series[0].valores.at(-1)).toBe(4)
  })
  it('período vazio: gráficos vazios', () => {
    const g = graficosDoPainel(base([]))
    expect(g.every(graficoVazio)).toBe(true)
  })
  it('filtros em texto', () => {
    expect(descreverFiltros(FILTROS_VAZIOS, nomes)).toBe('Sem filtros')
    expect(descreverFiltros({ ...FILTROS_VAZIOS, unidadeId: 'u2', funcaoId: 'f1' }, nomes)).toBe('Unidade: Campus Centro / Culto, Função: Vocal')
  })
})

describe('aviso de meses só com totais', () => {
  it('nenhum, um ou vários meses', async () => {
    const { avisoSoTotais } = await import('./relatorios')
    expect(avisoSoTotais([])).toBeUndefined()
    expect(avisoSoTotais(['2025-11-01'])).toBe('O mês nov/2025 só tem totais guardados, porque passou do prazo de guarda: entra nos indicadores, nos gráficos e nos relatórios de volume e por grupo, mas não no relatório por pessoa nem na lista de chegada.')
    expect(avisoSoTotais(['2025-11-01', '2025-12-01', '2026-01-01'])).toMatch(/^Os meses nov\/2025, dez\/2025 e jan\/2026 só têm totais guardados/)
  })
})

describe('totais guardados nos indicadores e nos agrupamentos', () => {
  const t = (extra: Partial<TotalMensal>): TotalMensal => ({
    mes: '2026-11-01', ministerioId: 'm1', ministerioNome: 'Louvor', tipoEventoNome: 'culto de DOMINGO', tipoEscalaNome: null, localNome: 'Templo principal',
    funcaoNome: 'Vocal', escalados: 10, noHorario: 6, depoisDoInicio: 2, foraDoLocal: 1, semConfirmacao: 1, ...extra,
  })
  const totais = [
    t({}),
    t({ ministerioId: 'apagado', ministerioNome: 'Kids', tipoEventoNome: 'Vigília', localNome: 'Ginásio', funcaoNome: 'Vocal' }),
    t({ ministerioId: 'm2', ministerioNome: 'Recepção', funcaoNome: 'Vocal', escalados: 4, noHorario: 4, depoisDoInicio: 0, foraDoLocal: 0, semConfirmacao: 0 }),
  ]
  const b = base(itensExemplo, totais)

  it('a soma dos cartões bate com o total do Volume (vivos mais totais)', async () => {
    const { indicadoresDoPeriodo } = await import('./relatorios')
    const ind = indicadoresDoPeriodo(b)
    const volume = montarRelatorio('volume', b)
    const totaisAno = volume.linhas.filter((l) => String(l[0]).startsWith('Total de'))
    expect(ind.escalados).toBe(totaisAno.reduce((s, l) => s + (l[1] as number), 0))
    expect(ind.escalados).toBe(4 + 24)
    const c = cartoesIndicadores(ind)
    expect(c.find((x) => x.rotulo === 'Escalados')?.valor).toBe(28)
    expect(c.find((x) => x.rotulo === 'No horário')?.valor).toBe(1 + 16)
  })
  it('por ministério: id atual, ministério apagado pelo nome guardado; tipo de evento pelo nome sem caixa; função do mesmo ministério', () => {
    expect(montarRelatorio('ministerio', b).linhas.map((l) => [l[1], l[2]])).toEqual([['Louvor', 13], ['Kids', 10], ['Recepção', 5]])
    expect(montarRelatorio('tipo_evento', b).linhas.map((l) => [l[0], l[1]])).toEqual([['Culto de domingo', 17], ['Vigília', 10], ['Sem tipo de evento', 1]])
    expect(montarRelatorio('local', b).linhas.map((l) => [l[0], l[1]])).toEqual([['Templo principal', 17], ['Ginásio', 10], ['Sala de ensaio', 1]])
    // "Vocal" do Louvor liga à função cadastrada; o de Kids e o da Recepção ficam com o ministério ao lado
    expect(montarRelatorio('funcao', b).linhas.map((l) => [l[0], l[1]])).toEqual([['Vocal (Louvor)', 11], ['Vocal (Kids)', 10], ['Vocal (Recepção)', 4], ['Sem função', 3]])
    const g = graficosDoPainel(b).find((x) => x.id === 'ministerio')!
    expect(g.categorias).toEqual(['Louvor', 'Kids', 'Recepção'])
  })
  it('por pessoa e chegada ficam sem os totais', () => {
    expect(montarRelatorio('pessoa', b).linhas.reduce((s, l) => s + (l[1] as number), 0)).toBe(4)
    expect(montarRelatorio('chegada', b).linhas).toHaveLength(4)
  })
})

describe('ajustes da revisão', () => {
  it('em andamento: rótulo igual ao do cartão e coluna própria nas tabelas quando há algum', () => {
    const agoraMesmo = new Date(AGORA.getTime() - 10 * 60_000).toISOString()
    const b = base([...itensExemplo, item('aguardando', agoraMesmo, { vinculoId: 'p3' })])
    expect(montarRelatorio('chegada', b).linhas.at(-1)?.[7]).toBe('Em andamento')
    for (const id of ['tipo_evento', 'ministerio', 'local', 'pessoa', 'volume'] as const) {
      const t = montarRelatorio(id, b)
      expect(t.colunas, id).toContain('Em andamento')
      expect(t.linhas.every((l) => l.length === t.colunas.length), id).toBe(true)
    }
    expect(montarRelatorio('pessoa', base(itensExemplo)).colunas).not.toContain('Em andamento')
  })
  it('ministérios homônimos levam a unidade no rótulo', async () => {
    const { rotuloMinisterio } = await import('./relatorios')
    const n = { ...nomes, ministerios: [...nomes.ministerios, { id: 'm3', nome: 'Louvor', unidadeId: null }] }
    expect(rotuloMinisterio(n, 'm1')).toBe('Louvor (Campus Centro / Culto / Música)')
    expect(rotuloMinisterio(n, 'm3')).toBe('Louvor (sem unidade)')
    expect(rotuloMinisterio(nomes, 'm1')).toBe('Louvor')
  })
  it('pessoa que o perfil não lê aparece como fora do escopo', async () => {
    const { PESSOA_FORA } = await import('./relatorios')
    const t = montarRelatorio('pessoa', base([item('presente', '2026-12-06T12:00:00Z', { vinculoId: 'desconhecida' })]))
    expect(t.linhas[0][0]).toBe(PESSOA_FORA)
  })
})
