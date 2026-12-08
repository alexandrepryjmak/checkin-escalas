// Linhas dos oito relatórios e dados dos gráficos do painel. Puro: a tela, o Excel, o PDF e o PowerPoint
// recebem as mesmas tabelas e os mesmos gráficos, já em texto e números.
import { partesLocais } from './escala'
import { caminhoDaUnidade, type Unidade } from './estrutura'
import {
  agrupar, calcularIndicadores, categoria, chaveDoBalde, INDICADORES_ZERO, indicadoresDoTotal, ordenarGrupos, percentual, ROTULO_CATEGORIA, SEM_CLASSIFICACAO,
  serieEvolucao, somarIndicadores, type Categoria, type Filtros, type Indicadores, type ItemIndicador, type LinhaGrupo, type TotalMensal,
} from './indicadores'
import { ROTULO_SAIDA_PAINEL, rotuloDistancia } from './painel'
import type { Regras } from './regras'
import type { SituacaoSaida } from './tipos'

/** Um item com o que o relatório de chegada mostra além dos indicadores. Nunca há coordenadas. */
export type ItemRelatorio = ItemIndicador & {
  saida?: SituacaoSaida
  entradaEm?: Date | null
  /** Distância aproximada de quem tocou longe do local, só quando o banco deixa o perfil ver (registros_visiveis). */
  distanciaM?: number | null
}

export type Nomes = {
  eventos: { id: string; nome: string; tipoEventoId?: string | null }[]
  locais: { id: string; nome: string }[]
  ministerios: { id: string; nome: string; unidadeId?: string | null }[]
  unidades: Unidade[]
  pessoas: { id: string; nome: string }[]
  funcoes: { id: string; nome: string; ministerioId?: string }[]
  tiposEvento: { id: string; nome: string }[]
  tiposEscala: { id: string; nome: string }[]
}

export type BaseRelatorio = {
  fuso: string
  regras: Regras
  agora: Date
  periodo: { de: string; ate: string }
  itens: ItemRelatorio[]
  totais: TotalMensal[]
  nomes: Nomes
}

/** Contagem com o percentual sobre escalados (decisão de 07/12: o percentual aparece em tudo). */
export type ContagemPct = { n: number; p: number | null }
export type Celula = string | number | ContagemPct

export const ehContagem = (c: Celula): c is ContagemPct => typeof c === 'object' && c !== null

export type IdRelatorio = 'chegada' | 'volume' | 'tipo_evento' | 'tipo_escala' | 'ministerio' | 'funcao' | 'local' | 'pessoa'

export type Tabela = { id: IdRelatorio | string; titulo: string; colunas: string[]; linhas: Celula[][]; nota?: string }

export const RELATORIOS: { id: IdRelatorio; titulo: string }[] = [
  { id: 'chegada', titulo: 'Chegada' },
  { id: 'volume', titulo: 'Volume' },
  { id: 'tipo_evento', titulo: 'Por tipo de evento' },
  { id: 'tipo_escala', titulo: 'Por tipo de escala' },
  { id: 'ministerio', titulo: 'Por ministério' },
  { id: 'funcao', titulo: 'Por função' },
  { id: 'local', titulo: 'Por local' },
  { id: 'pessoa', titulo: 'Por pessoa' },
]

const nomeEm = (lista: { id: string; nome: string }[], id: string | null | undefined, padrao: string) =>
  (id ? lista.find((x) => x.id === id)?.nome : undefined) ?? padrao

const cp = (n: number, total: number): ContagemPct => ({ n, p: percentual(n, total) })

/** Colunas de contagem; "Em andamento" só entra quando alguma linha tem escala com a janela ainda aberta. */
const colunasContagem = (andamento: boolean) => [
  'Escalados', 'No horário', 'Depois do início', 'Longe do local', 'Sem confirmação', ...(andamento ? ['Em andamento'] : []), 'A acontecer',
]
const celulasContagem = (ind: Indicadores, andamento: boolean): Celula[] => [
  ind.escalados,
  cp(ind.noHorario, ind.escalados),
  cp(ind.depoisDoInicio, ind.escalados),
  cp(ind.foraDoLocal, ind.escalados),
  cp(ind.semConfirmacao, ind.escalados),
  ...(andamento ? [cp(ind.emAndamento, ind.escalados)] : []),
  ind.aAcontecer,
]
const temAndamento = (inds: Indicadores[]) => inds.some((i) => i.emAndamento > 0)

/** Indicadores do período: os itens vivos mais os totais guardados dos meses já limpos (contagens agregadas). */
export function indicadoresDoPeriodo(b: BaseRelatorio): Indicadores {
  return b.totais.reduce((s, t) => somarIndicadores(s, indicadoresDoTotal(t)), calcularIndicadores(b.itens, b.regras, b.agora))
}

// ---------- Agrupamentos de cada dimensão ----------
// Os totais guardados (sem nomes de pessoas) entram nos agrupamentos pela dimensão que a tabela guarda: o nome
// é ligado ao cadastro atual quando bate (sem diferenciar caixa); senão vira um grupo próprio com o nome guardado.

const PREFIXO_NOME = 'nome:'
const chaveNomeTotal = (nome: string) => nome.trim().toLowerCase()

function agruparComTotais<T extends ItemIndicador>(
  b: BaseRelatorio,
  chaveItem: (i: T) => string,
  rotuloDe: (chave: string) => string,
  chaveTotal: (t: TotalMensal) => { chave: string; rotulo?: string },
): LinhaGrupo[] {
  const grupos = new Map(agrupar(b.itens as T[], chaveItem, rotuloDe, b.regras, b.agora).map((g) => [g.chave, g]))
  for (const t of b.totais) {
    const { chave, rotulo } = chaveTotal(t)
    const g = grupos.get(chave) ?? { chave, rotulo: rotulo ?? rotuloDe(chave), ind: { ...INDICADORES_ZERO } }
    g.ind = somarIndicadores(g.ind, indicadoresDoTotal(t))
    grupos.set(chave, g)
  }
  return ordenarGrupos([...grupos.values()])
}

/** Liga um nome guardado ao cadastro atual (mesmo nome) ou cria a chave do nome. */
function chavePorNome(lista: { id: string; nome: string }[], nome: string | null, rotuloNulo?: string): { chave: string; rotulo?: string } {
  if (nome === null) return { chave: SEM_CLASSIFICACAO, rotulo: rotuloNulo }
  const achado = lista.find((x) => chaveNomeTotal(x.nome) === chaveNomeTotal(nome))
  return achado ? { chave: achado.id } : { chave: PREFIXO_NOME + chaveNomeTotal(nome), rotulo: nome }
}

const tipoDoEvento = (b: BaseRelatorio) => new Map(b.nomes.eventos.map((e) => [e.id, e.tipoEventoId ?? null]))

export function porTipoDeEvento(b: BaseRelatorio): LinhaGrupo[] {
  const tipos = tipoDoEvento(b)
  return agruparComTotais(b, (i) => tipos.get(i.eventoId) ?? SEM_CLASSIFICACAO, (k) => nomeEm(b.nomes.tiposEvento, k, 'Sem tipo de evento'), (t) =>
    chavePorNome(b.nomes.tiposEvento, t.tipoEventoNome),
  )
}
export function porTipoDeEscala(b: BaseRelatorio): LinhaGrupo[] {
  return agruparComTotais(b, (i) => i.tipoEscalaId ?? SEM_CLASSIFICACAO, (k) => nomeEm(b.nomes.tiposEscala, k, 'Sem tipo de escala'), (t) =>
    chavePorNome(b.nomes.tiposEscala, t.tipoEscalaNome),
  )
}

/** Nome do ministério; homônimos (em unidades diferentes) levam a unidade entre parênteses. */
export function rotuloMinisterio(n: Nomes, id: string): string {
  const m = n.ministerios.find((x) => x.id === id)
  if (!m) return 'Ministério'
  const homonimo = n.ministerios.some((x) => x.id !== id && chaveNomeTotal(x.nome) === chaveNomeTotal(m.nome))
  if (!homonimo) return m.nome
  return `${m.nome} (${m.unidadeId ? caminhoDaUnidade(n.unidades, m.unidadeId) || 'sem unidade' : 'sem unidade'})`
}

export function porMinisterio(b: BaseRelatorio): LinhaGrupo[] {
  return agruparComTotais(b, (i) => i.ministerioId, (k) => rotuloMinisterio(b.nomes, k), (t) =>
    t.ministerioId && b.nomes.ministerios.some((m) => m.id === t.ministerioId)
      ? { chave: t.ministerioId }
      : { chave: PREFIXO_NOME + chaveNomeTotal(t.ministerioNome), rotulo: t.ministerioNome },
  )
}
/** Função com o ministério ao lado: funções de ministérios diferentes podem ter o mesmo nome. */
export function porFuncao(b: BaseRelatorio): LinhaGrupo[] {
  return agruparComTotais(
    b,
    (i) => i.funcaoId ?? SEM_CLASSIFICACAO,
    (k) => {
      if (k === SEM_CLASSIFICACAO) return 'Sem função'
      const f = b.nomes.funcoes.find((x) => x.id === k)
      const m = f?.ministerioId ? nomeEm(b.nomes.ministerios, f.ministerioId, '') : ''
      return f ? (m ? `${f.nome} (${m})` : f.nome) : 'Função'
    },
    (t) => {
      if (t.funcaoNome === null) return { chave: SEM_CLASSIFICACAO }
      const f = b.nomes.funcoes.find((x) => chaveNomeTotal(x.nome) === chaveNomeTotal(t.funcaoNome!) && (x.ministerioId ?? null) === t.ministerioId)
      return f ? { chave: f.id } : { chave: `${PREFIXO_NOME}${chaveNomeTotal(t.funcaoNome)}|${chaveNomeTotal(t.ministerioNome)}`, rotulo: `${t.funcaoNome} (${t.ministerioNome})` }
    },
  )
}
export function porLocal(b: BaseRelatorio): LinhaGrupo[] {
  return agruparComTotais(b, (i) => i.localId, (k) => nomeEm(b.nomes.locais, k, 'Local'), (t) => chavePorNome(b.nomes.locais, t.localNome, 'Sem local'))
}

// ---------- Os oito relatórios ----------

/** Pessoa que o perfil não lê mais (por exemplo, saiu do ministério do líder depois de escalada). */
export const PESSOA_FORA = 'Pessoa fora do seu escopo'

const ORDEM_CATEGORIA: Categoria[] = ['no_horario', 'depois_do_inicio', 'fora_do_local', 'sem_confirmacao', 'em_andamento', 'a_acontecer']
const dataBr = (iso: string) => iso.split('-').reverse().join('/')
const capitalizar = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** 1. Chegada: por evento e horário, cada pessoa com a situação, a hora da chegada e, quando permitido, a distância aproximada. */
export function relatorioChegada(b: BaseRelatorio): Tabela {
  const nomePessoa = (id: string) => nomeEm(b.nomes.pessoas, id, PESSOA_FORA)
  const nomeEvento = (id: string) => nomeEm(b.nomes.eventos, id, 'Evento')
  const nomeLocal = (id: string) => nomeEm(b.nomes.locais, id, 'Local')
  const linhas = b.itens
    .map((i) => ({ i, c: categoria(i, b.regras, b.agora) }))
    .filter(({ c }) => c !== 'a_acontecer')
    .sort(
      (x, y) =>
        x.i.inicio.getTime() - y.i.inicio.getTime() ||
        nomeEvento(x.i.eventoId).localeCompare(nomeEvento(y.i.eventoId), 'pt-BR') ||
        nomeLocal(x.i.localId).localeCompare(nomeLocal(y.i.localId), 'pt-BR') ||
        ORDEM_CATEGORIA.indexOf(x.c) - ORDEM_CATEGORIA.indexOf(y.c) ||
        nomePessoa(x.i.vinculoId).localeCompare(nomePessoa(y.i.vinculoId), 'pt-BR'),
    )
    .map(({ i, c }) => {
      const inicio = partesLocais(i.inicio, b.fuso)
      const chegou = c === 'no_horario' || c === 'depois_do_inicio'
      return [
        dataBr(inicio.data),
        `${inicio.hora} às ${partesLocais(i.fim, b.fuso).hora}`,
        nomeEvento(i.eventoId),
        nomeLocal(i.localId),
        nomeEm(b.nomes.ministerios, i.ministerioId, 'Ministério'),
        nomeEm(b.nomes.funcoes, i.funcaoId, ''),
        nomePessoa(i.vinculoId),
        ROTULO_CATEGORIA[c],
        chegou && i.entradaEm ? partesLocais(i.entradaEm, b.fuso).hora : '',
        c === 'fora_do_local' && i.distanciaM != null ? capitalizar(rotuloDistancia(i.distanciaM)) : '',
        chegou && i.saida ? capitalizar(ROTULO_SAIDA_PAINEL[i.saida]) : '',
      ] as Celula[]
    })
  return {
    id: 'chegada',
    titulo: 'Chegada',
    colunas: ['Data', 'Horário', 'Evento', 'Local', 'Ministério', 'Função', 'Pessoa', 'Chegada', 'Hora da chegada', 'Distância aproximada', 'Saída'],
    linhas,
    nota: 'A distância aproximada só aparece para os perfis que a regra da igreja permite. Escalas que ainda não começaram ficam fora.',
  }
}

const MESES_LONGOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
/** 'nov/2025' para '2025-11-01'. */
export const rotuloMes = (mes: string) => `${MESES_LONGOS[Number(mes.slice(5, 7)) - 1]}/${mes.slice(0, 4)}`
export const SEM_DETALHE = 'sem detalhe'

/** 2. Volume: escalas e pessoas escaladas por mês e por ano, com os totais guardados dos meses já limpos. */
export function relatorioVolume(b: BaseRelatorio): Tabela {
  type Acumulado = { ind: Indicadores; pessoas: Set<string>; comTotais: boolean }
  const novo = (): Acumulado => ({ ind: { ...INDICADORES_ZERO }, pessoas: new Set(), comTotais: false })
  const meses = new Map<string, Acumulado>()
  const anos = new Map<string, Acumulado>()
  for (const mes of mesesDoPeriodo(b.periodo)) meses.set(mes, novo())
  const acumular = (mes: string, f: (a: Acumulado) => void) => {
    const m = meses.get(mes) ?? novo()
    meses.set(mes, m)
    f(m)
    const a = anos.get(mes.slice(0, 4)) ?? novo()
    anos.set(mes.slice(0, 4), a)
    f(a)
  }
  for (const i of b.itens) {
    const c = categoria(i, b.regras, b.agora)
    const mes = chaveDoBalde(partesLocais(i.inicio, b.fuso).data, 'mes')
    acumular(mes, (a) => {
      a.ind = somarIndicadores(a.ind, indicadorDe(c))
      if (c !== 'a_acontecer') a.pessoas.add(i.vinculoId)
    })
  }
  for (const t of b.totais) {
    acumular(t.mes, (a) => {
      a.ind = somarIndicadores(a.ind, indicadoresDoTotal(t))
      a.comTotais = true
    })
  }
  const andamento = temAndamento([...anos.values()].map((a) => a.ind))
  const linha = (rotulo: string, a: Acumulado): Celula[] => {
    const [escalados, ...resto] = celulasContagem(a.ind, andamento)
    return [rotulo, escalados, a.comTotais ? SEM_DETALHE : a.pessoas.size, ...resto]
  }
  const linhas: Celula[][] = []
  for (const [mes, a] of [...meses].sort(([x], [y]) => x.localeCompare(y))) linhas.push(linha(rotuloMes(mes), a))
  for (const [ano, a] of [...anos].sort(([x], [y]) => x.localeCompare(y))) linhas.push(linha(`Total de ${ano}`, a))
  return {
    id: 'volume',
    titulo: 'Volume',
    colunas: ['Período', 'Escalas', 'Pessoas escaladas', ...colunasContagem(andamento).slice(1)],
    linhas,
    nota: b.totais.length > 0 ? 'Meses com totais guardados após o prazo de guarda não têm o detalhe por pessoa.' : undefined,
  }
}

function indicadorDe(c: Categoria): Indicadores {
  const ind = { ...INDICADORES_ZERO }
  if (c === 'a_acontecer') ind.aAcontecer = 1
  else {
    ind.escalados = 1
    if (c === 'no_horario') ind.noHorario = 1
    else if (c === 'depois_do_inicio') ind.depoisDoInicio = 1
    else if (c === 'fora_do_local') ind.foraDoLocal = 1
    else if (c === 'sem_confirmacao') ind.semConfirmacao = 1
    else ind.emAndamento = 1
  }
  return ind
}

/** Meses ('YYYY-MM-01') do período, em ordem. */
export function mesesDoPeriodo(p: { de: string; ate: string }): string[] {
  const saida: string[] = []
  let [a, m] = p.de.split('-').map(Number)
  const [a2, m2] = p.ate.split('-').map(Number)
  while (a < a2 || (a === a2 && m <= m2)) {
    saida.push(`${a}-${String(m).padStart(2, '0')}-01`)
    m++
    if (m > 12) {
      m = 1
      a++
    }
  }
  return saida
}

function tabelaDeGrupos(id: IdRelatorio, titulo: string, coluna: string, grupos: LinhaGrupo[]): Tabela {
  const andamento = temAndamento(grupos.map((g) => g.ind))
  return { id, titulo, colunas: [coluna, ...colunasContagem(andamento)], linhas: grupos.map((g) => [g.rotulo, ...celulasContagem(g.ind, andamento)]) }
}

export function relatorioTipoEvento(b: BaseRelatorio): Tabela {
  return tabelaDeGrupos('tipo_evento', 'Por tipo de evento', 'Tipo de evento', porTipoDeEvento(b))
}
export function relatorioTipoEscala(b: BaseRelatorio): Tabela {
  return tabelaDeGrupos('tipo_escala', 'Por tipo de escala', 'Tipo de escala', porTipoDeEscala(b))
}
export function relatorioFuncao(b: BaseRelatorio): Tabela {
  return tabelaDeGrupos('funcao', 'Por função', 'Função', porFuncao(b))
}

/** 5. Por ministério, com a unidade acima (caminho na estrutura). */
export function relatorioMinisterio(b: BaseRelatorio): Tabela {
  const unidadeDe = (ministerioId: string) => {
    const u = b.nomes.ministerios.find((m) => m.id === ministerioId)?.unidadeId
    return u ? caminhoDaUnidade(b.nomes.unidades, u) || 'Sem unidade' : 'Sem unidade'
  }
  const grupos = porMinisterio(b)
  const andamento = temAndamento(grupos.map((g) => g.ind))
  return {
    id: 'ministerio',
    titulo: 'Por ministério',
    colunas: ['Unidade', 'Ministério', ...colunasContagem(andamento)],
    linhas: grupos.map((g) => [unidadeDe(g.chave), g.rotulo, ...celulasContagem(g.ind, andamento)]),
  }
}

/** 7. Por local: chegadas confirmadas no local (no horário ou depois do início) e toques longe do local. */
export function relatorioLocal(b: BaseRelatorio): Tabela {
  const grupos = porLocal(b)
  const andamento = temAndamento(grupos.map((g) => g.ind))
  return {
    id: 'local',
    titulo: 'Por local',
    colunas: ['Local', 'Escalados', 'Chegadas confirmadas no local', 'Toques longe do local', 'Sem confirmação', ...(andamento ? ['Em andamento'] : []), 'A acontecer'],
    linhas: grupos.map((g) => [
      g.rotulo,
      g.ind.escalados,
      cp(g.ind.noHorario + g.ind.depoisDoInicio, g.ind.escalados),
      cp(g.ind.foraDoLocal, g.ind.escalados),
      cp(g.ind.semConfirmacao, g.ind.escalados),
      ...(andamento ? [cp(g.ind.emAndamento, g.ind.escalados)] : []),
      g.ind.aAcontecer,
    ]),
  }
}

/** 8. Por pessoa, em ordem alfabética. */
export function relatorioPessoa(b: BaseRelatorio): Tabela {
  const grupos = agrupar(b.itens, (i) => i.vinculoId, (k) => nomeEm(b.nomes.pessoas, k, PESSOA_FORA), b.regras, b.agora).sort((x, y) =>
    x.rotulo.localeCompare(y.rotulo, 'pt-BR'),
  )
  const andamento = temAndamento(grupos.map((g) => g.ind))
  return {
    id: 'pessoa',
    titulo: 'Por pessoa',
    colunas: ['Pessoa', 'Escalas', ...colunasContagem(andamento).slice(1)],
    linhas: grupos.map((g) => [g.rotulo, ...celulasContagem(g.ind, andamento)]),
  }
}

const MONTADORES: Record<IdRelatorio, (b: BaseRelatorio) => Tabela> = {
  chegada: relatorioChegada,
  volume: relatorioVolume,
  tipo_evento: relatorioTipoEvento,
  tipo_escala: relatorioTipoEscala,
  ministerio: relatorioMinisterio,
  funcao: relatorioFuncao,
  local: relatorioLocal,
  pessoa: relatorioPessoa,
}

export function montarRelatorio(id: IdRelatorio, b: BaseRelatorio): Tabela {
  return MONTADORES[id](b)
}

// ---------- Indicadores em cartões ----------

export type Cartao = { rotulo: string; valor: number; percentual: number | null | undefined }

/** Cartões do painel. Escalados e A acontecer sem percentual; Em andamento só quando houver. */
export function cartoesIndicadores(ind: Indicadores): Cartao[] {
  const c: Cartao[] = [
    { rotulo: 'Escalados', valor: ind.escalados, percentual: undefined },
    { rotulo: 'No horário', valor: ind.noHorario, percentual: percentual(ind.noHorario, ind.escalados) },
    { rotulo: 'Depois do início', valor: ind.depoisDoInicio, percentual: percentual(ind.depoisDoInicio, ind.escalados) },
    { rotulo: 'Longe do local', valor: ind.foraDoLocal, percentual: percentual(ind.foraDoLocal, ind.escalados) },
    { rotulo: 'Sem confirmação', valor: ind.semConfirmacao, percentual: percentual(ind.semConfirmacao, ind.escalados) },
  ]
  if (ind.emAndamento > 0) c.push({ rotulo: 'Em andamento', valor: ind.emAndamento, percentual: percentual(ind.emAndamento, ind.escalados) })
  c.push({ rotulo: 'A acontecer', valor: ind.aAcontecer, percentual: undefined })
  return c
}

// ---------- Gráficos ----------

export type Serie = { nome: string; valores: number[] }
export type Grafico = { id: string; titulo: string; tipo: 'linha' | 'barras'; categorias: string[]; series: Serie[] }

/** Paleta dos gráficos: série principal em ciano, demais em grafite e cinzas. */
export const CORES_GRAFICO = ['#00D4FF', '#333333', '#5C5C5C', '#ABABAB']

/** Barras com mais grupos que isto juntam o resto em "Outros". */
export const MAX_BARRAS = 12

const SERIES_SITUACAO = ['No horário', 'Depois do início', 'Longe do local', 'Sem confirmação']

function barras(id: string, titulo: string, grupos: LinhaGrupo[]): Grafico {
  const comEscala = grupos.filter((g) => g.ind.escalados > 0)
  let lista = comEscala
  if (comEscala.length > MAX_BARRAS) {
    const resto = comEscala.slice(MAX_BARRAS - 1).reduce((s, g) => somarIndicadores(s, g.ind), { ...INDICADORES_ZERO })
    lista = [...comEscala.slice(0, MAX_BARRAS - 1), { chave: '__outros', rotulo: 'Outros', ind: resto }]
  }
  return {
    id,
    titulo,
    tipo: 'barras',
    categorias: lista.map((g) => g.rotulo),
    series: [
      { nome: SERIES_SITUACAO[0], valores: lista.map((g) => g.ind.noHorario) },
      { nome: SERIES_SITUACAO[1], valores: lista.map((g) => g.ind.depoisDoInicio) },
      { nome: SERIES_SITUACAO[2], valores: lista.map((g) => g.ind.foraDoLocal) },
      // em andamento entra junto com sem confirmação no gráfico: a barra soma os escalados
      { nome: SERIES_SITUACAO[3], valores: lista.map((g) => g.ind.semConfirmacao + g.ind.emAndamento) },
    ],
  }
}

/** Os seis gráficos do painel: evolução e barras por ministério, tipo de evento, tipo de escala, função e local. */
export function graficosDoPainel(b: BaseRelatorio): Grafico[] {
  const evolucao = serieEvolucao(b.itens, b.totais, b.periodo, b.fuso, b.regras, b.agora)
  return [
    {
      id: 'evolucao',
      titulo: evolucao.granularidade === 'semana' ? 'Evolução por semana' : 'Evolução por mês',
      tipo: 'linha',
      categorias: evolucao.baldes.map((x) => x.rotulo),
      series: [
        { nome: 'No horário', valores: evolucao.baldes.map((x) => x.ind.noHorario) },
        { nome: 'Escalados', valores: evolucao.baldes.map((x) => x.ind.escalados) },
      ],
    },
    barras('ministerio', 'Por ministério', porMinisterio(b)),
    barras('tipo_evento', 'Por tipo de evento', porTipoDeEvento(b)),
    barras('tipo_escala', 'Por tipo de escala', porTipoDeEscala(b)),
    barras('funcao', 'Por função', porFuncao(b)),
    barras('local', 'Por local', porLocal(b)),
  ]
}

/** Total de cada categoria do gráfico de barras (soma das séries), para o rótulo direto. */
export function totalDaCategoria(g: Grafico, k: number): number {
  return g.series.reduce((s, x) => s + (x.valores[k] ?? 0), 0)
}

/** O gráfico tem algo a desenhar? */
export function graficoVazio(g: Grafico): boolean {
  return g.categorias.length === 0 || g.series.every((s) => s.valores.every((v) => v === 0))
}

/** Tabela equivalente ao gráfico (acessibilidade e exportação). */
export function tabelaDoGrafico(g: Grafico): Tabela {
  const colunaCategoria = g.tipo === 'linha' ? 'Período' : g.titulo.replace(/^Por /, '').replace(/^./, (c) => c.toUpperCase())
  return {
    id: `grafico-${g.id}`,
    titulo: g.titulo,
    colunas: [colunaCategoria, ...g.series.map((s) => s.nome), ...(g.tipo === 'barras' ? ['Escalados'] : [])],
    linhas: g.categorias.map((c, k) => [c, ...g.series.map((s) => s.valores[k]), ...(g.tipo === 'barras' ? [totalDaCategoria(g, k)] : [])]),
  }
}

// ---------- Texto de período e filtros ----------

export function rotuloPeriodo(p: { de: string; ate: string }): string {
  return `${dataBr(p.de)} a ${dataBr(p.ate)}`
}

/** Filtros escolhidos, em texto, para o cabeçalho das exportações. */
export function descreverFiltros(f: Filtros, n: Nomes & { unidades: Unidade[] }): string {
  const partes: string[] = []
  if (f.unidadeId) partes.push(`Unidade: ${caminhoDaUnidade(n.unidades, f.unidadeId)}`)
  if (f.ministerioId) partes.push(`Ministério: ${nomeEm(n.ministerios, f.ministerioId, '')}`)
  if (f.tipoEventoId) partes.push(`Tipo de evento: ${nomeEm(n.tiposEvento, f.tipoEventoId, '')}`)
  if (f.tipoEscalaId) partes.push(`Tipo de escala: ${nomeEm(n.tiposEscala, f.tipoEscalaId, '')}`)
  if (f.localId) partes.push(`Local: ${nomeEm(n.locais, f.localId, '')}`)
  if (f.funcaoId) partes.push(`Função: ${nomeEm(n.funcoes, f.funcaoId, '')}`)
  return partes.length > 0 ? partes.join(', ') : 'Sem filtros'
}

/** Texto de uma célula para tela, PDF e PowerPoint: "12 (75%)", "0 (sem dados)". */
export function textoCelula(c: Celula): string {
  if (ehContagem(c)) return c.p === null ? `${c.n} (sem dados)` : `${c.n} (${c.p}%)`
  return typeof c === 'number' ? String(c) : c
}

/** Aviso da tela e dos arquivos quando o período tem meses só com totais guardados. */
export function avisoSoTotais(meses: string[]): string | undefined {
  if (meses.length === 0) return undefined
  const lista = meses.map(rotuloMes)
  const fim = 'entram nos indicadores, nos gráficos e nos relatórios de volume e por grupo, mas não no relatório por pessoa nem na lista de chegada.'
  if (lista.length === 1) return `O mês ${lista[0]} só tem totais guardados, porque passou do prazo de guarda: ${fim.replace('entram', 'entra')}`
  return `Os meses ${lista.slice(0, -1).join(', ')} e ${lista.at(-1)} só têm totais guardados, porque passaram do prazo de guarda: ${fim}`
}
