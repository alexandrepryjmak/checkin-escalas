import { rotuloPercentual } from '../../../shared/indicadores'
import { CORES_GRAFICO, graficoVazio, textoCelula, type Tabela } from '../../../shared/relatorios'
import { TIPO_ARQUIVO, textoGeradoEm, textoPeriodo, type Pacote } from './pacote'

// 16:9 (10 x 5,625 polegadas). Capa em grafite com título em bege; slides de conteúdo em fundo bege.
// Fontes substitutas que existem em qualquer PowerPoint: Georgia (títulos), Arial (texto), Consolas (rótulos).

const GRAFITE = '141414'
const TEXTO = '333333'
const SUAVE = '5C5C5C'
const BEGE = 'F5F5DC'
const BRANCO = 'FFFFFF'
const TITULO = 'Georgia'
const CORPO = 'Arial'
const MONO = 'Consolas'
const CORES = CORES_GRAFICO.map((c) => c.replace('#', ''))

/** Linhas de tabela por slide. */
export const LINHAS_POR_SLIDE = 12

/** No máximo 5 slides por tabela: listas longas (Chegada, Por pessoa) ficam completas no Excel e no PDF. */
export const MAX_SLIDES_POR_TABELA = 5

/** Quebra a tabela em pedaços de até 12 linhas. */
export function pedacos<T>(linhas: T[], tamanho = LINHAS_POR_SLIDE): T[][] {
  if (linhas.length === 0) return [[]]
  const saida: T[][] = []
  for (let k = 0; k < linhas.length; k += tamanho) saida.push(linhas.slice(k, k + tamanho))
  return saida
}

export async function montarPptx(p: Pacote): Promise<Blob> {
  const { default: PptxGenJS } = await import('pptxgenjs')
  const pptx = new PptxGenJS()
  pptx.layout = 'LAYOUT_16x9'
  pptx.author = p.igreja
  pptx.company = p.igreja
  pptx.title = `${p.titulo}, ${p.igreja}`

  pptx.defineSlideMaster({
    title: 'CONTEUDO',
    background: { color: BEGE },
    objects: [
      { text: { text: `${p.igreja}  |  ${textoPeriodo(p)}`, options: { x: 0.4, y: 5.2, w: 7, h: 0.3, fontFace: MONO, fontSize: 8, color: SUAVE } } },
    ],
    slideNumber: { x: 9.1, y: 5.2, w: 0.5, h: 0.3, fontFace: MONO, fontSize: 8, color: SUAVE },
  })

  const tituloDoSlide = (slide: ReturnType<typeof pptx.addSlide>, texto: string, sobre?: string) => {
    if (sobre) slide.addText(sobre.toUpperCase(), { x: 0.4, y: 0.25, w: 9.2, h: 0.3, fontFace: MONO, fontSize: 9, color: SUAVE, charSpacing: 2 })
    slide.addText(texto, { x: 0.4, y: 0.5, w: 9.2, h: 0.6, fontFace: TITULO, fontSize: 26, color: TEXTO })
  }

  // capa
  const capa = pptx.addSlide()
  capa.background = { color: GRAFITE }
  capa.addText(p.igreja.toUpperCase(), { x: 0.6, y: 1.2, w: 8.8, h: 0.4, fontFace: MONO, fontSize: 12, color: 'ABABAB', charSpacing: 3 })
  capa.addText(p.titulo, { x: 0.6, y: 1.7, w: 8.8, h: 1.2, fontFace: TITULO, fontSize: 44, color: BEGE })
  capa.addText(textoPeriodo(p), { x: 0.6, y: 3.0, w: 8.8, h: 0.4, fontFace: CORPO, fontSize: 16, color: BEGE })
  capa.addText(`Filtros: ${p.filtros}`, { x: 0.6, y: 3.45, w: 8.8, h: 0.6, fontFace: CORPO, fontSize: 12, color: 'ABABAB', valign: 'top' })
  capa.addShape(pptx.ShapeType.rect, { x: 0.6, y: 4.3, w: 1.2, h: 0.06, fill: { color: CORES[0] }, line: { color: CORES[0] } })
  capa.addText(`Gerado em ${textoGeradoEm(p)}`, { x: 0.6, y: 4.5, w: 8.8, h: 0.3, fontFace: MONO, fontSize: 9, color: 'ABABAB' })

  // indicadores
  const ind = pptx.addSlide({ masterName: 'CONTEUDO' })
  tituloDoSlide(ind, 'Indicadores', 'Resumo do período')
  const porLinha = 4
  const larguraCartao = 2.1
  p.cartoes.forEach((c, k) => {
    const x = 0.4 + (k % porLinha) * (larguraCartao + 0.27)
    const y = 1.4 + Math.floor(k / porLinha) * 1.65
    ind.addShape(pptx.ShapeType.roundRect, { x, y, w: larguraCartao, h: 1.45, fill: { color: BRANCO }, line: { color: 'D6D6D6', width: 0.75 }, rectRadius: 0.12 })
    ind.addText(c.rotulo.toUpperCase(), { x: x + 0.15, y: y + 0.1, w: larguraCartao - 0.3, h: 0.3, fontFace: MONO, fontSize: 9, color: SUAVE, charSpacing: 1 })
    ind.addText(String(c.valor), { x: x + 0.15, y: y + 0.4, w: larguraCartao - 0.3, h: 0.65, fontFace: TITULO, fontSize: 32, color: TEXTO })
    if (c.percentual !== undefined) ind.addText(rotuloPercentual(c.percentual), { x: x + 0.15, y: y + 1.02, w: larguraCartao - 0.3, h: 0.3, fontFace: CORPO, fontSize: 12, color: TEXTO })
  })
  if (p.aviso) ind.addText(p.aviso, { x: 0.4, y: 4.75, w: 9.2, h: 0.35, fontFace: CORPO, fontSize: 10, color: SUAVE })

  // um slide por gráfico, nativo e editável
  for (const g of p.graficos) {
    const slide = pptx.addSlide({ masterName: 'CONTEUDO' })
    tituloDoSlide(slide, g.titulo, 'Gráfico')
    if (graficoVazio(g)) {
      slide.addText('Sem escalas no período.', { x: 0.4, y: 2.4, w: 9.2, h: 0.5, fontFace: CORPO, fontSize: 16, color: SUAVE })
      continue
    }
    // barras horizontais crescem de baixo para cima: invertidas, a primeira categoria fica no alto, como na tela
    const inverter = <T,>(xs: T[]) => (g.tipo === 'barras' ? [...xs].reverse() : xs)
    const dados = g.series.map((s) => ({ name: s.nome, labels: inverter(g.categorias), values: inverter(s.valores) }))
    const comuns = {
      x: 0.4, y: 1.25, w: 9.2, h: 3.85,
      chartColors: CORES.slice(0, g.series.length),
      showLegend: true, legendPos: 'b' as const, legendFontFace: CORPO, legendFontSize: 10, legendColor: TEXTO,
      catAxisLabelFontFace: MONO, catAxisLabelFontSize: 9, catAxisLabelColor: TEXTO,
      valAxisLabelFontFace: MONO, valAxisLabelFontSize: 9, valAxisLabelColor: SUAVE,
      valGridLine: { color: 'D9D9D9', size: 0.5 },
      dataLabelFontFace: MONO, dataLabelFontSize: 8, dataLabelColor: TEXTO,
      showTitle: false,
    }
    if (g.tipo === 'linha') {
      slide.addChart(pptx.ChartType.line, dados, { ...comuns, lineSize: 2, lineDataSymbol: 'circle', lineDataSymbolSize: 6, showValue: true, dataLabelPosition: 't' })
    } else {
      slide.addChart(pptx.ChartType.bar, dados, {
        ...comuns, barDir: 'bar', barGrouping: 'stacked', barGapWidthPct: 60, showValue: true, dataLabelPosition: 'ctr',
      })
    }
  }

  // tabelas: até 12 linhas por slide
  const slideDeTabela = (t: Tabela, linhas: Tabela['linhas'], parte: number, partes: number, nota?: string) => {
    const slide = pptx.addSlide({ masterName: 'CONTEUDO' })
    tituloDoSlide(slide, partes > 1 ? `${t.titulo} (${parte} de ${partes})` : t.titulo, 'Relatório')
    if (linhas.length === 0) {
      slide.addText('Sem escalas no período.', { x: 0.4, y: 2.4, w: 9.2, h: 0.5, fontFace: CORPO, fontSize: 16, color: SUAVE })
      return
    }
    const fonte = t.colunas.length > 8 ? 7 : t.colunas.length > 6 ? 8 : 10
    const cab = t.colunas.map((c) => ({ text: c, options: { bold: true, color: BEGE, fill: { color: GRAFITE }, fontFace: CORPO, fontSize: fonte } }))
    const corpo = linhas.map((l, k) => l.map((c) => ({ text: textoCelula(c), options: { color: TEXTO, fill: { color: k % 2 === 0 ? BRANCO : 'F1F1F1' }, fontFace: CORPO, fontSize: fonte } })))
    slide.addTable([cab, ...corpo], { x: 0.4, y: 1.25, w: 9.2, border: { type: 'solid', pt: 0.5, color: 'D6D6D6' }, autoPage: false, valign: 'middle' })
    if (nota) slide.addText(nota, { x: 0.4, y: 4.85, w: 9.2, h: 0.3, fontFace: CORPO, fontSize: 10, color: SUAVE, italic: true })
  }
  for (const t of p.tabelas) {
    const partes = pedacos(t.linhas)
    const mostradas = partes.slice(0, MAX_SLIDES_POR_TABELA)
    const cortou = partes.length > mostradas.length
    const nota = cortou ? `Mostrando ${MAX_SLIDES_POR_TABELA * LINHAS_POR_SLIDE} de ${t.linhas.length} linhas. Lista completa no Excel ou no PDF.` : undefined
    mostradas.forEach((linhas, k) => slideDeTabela(t, linhas, k + 1, mostradas.length, k === mostradas.length - 1 ? nota : undefined))
  }
  // a tabela equivalente de cada gráfico não entra: o gráfico nativo já carrega os dados (Editar dados)

  const bytes = (await pptx.write({ outputType: 'uint8array' })) as Uint8Array
  return new Blob([bytes as BlobPart], { type: TIPO_ARQUIVO.pptx })
}
