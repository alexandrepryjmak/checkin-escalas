import type { jsPDF as JsPdf } from 'jspdf'
import { percentual, rotuloPercentual } from '../../../shared/indicadores'
import { CORES_GRAFICO, graficoVazio, textoCelula, totalDaCategoria, type Grafico } from '../../../shared/relatorios'
import { TIPO_ARQUIVO, textoGeradoEm, textoPeriodo, type Pacote } from './pacote'

// A4 em retrato, milímetros. Fontes padrão do PDF (sem embutir arquivo): Times no lugar da Fraunces, Helvetica
// no lugar da Inter e Courier no lugar da IBM Plex Mono. Elas cobrem o português (Latin-1); o que estiver fora
// disso é trocado por um equivalente próximo antes de escrever.

const PAGINA = { largura: 210, altura: 297, margem: 14 }
const UTIL = PAGINA.largura - 2 * PAGINA.margem
const GRAFITE: [number, number, number] = [20, 20, 20]
const TEXTO: [number, number, number] = [51, 51, 51]
const SUAVE: [number, number, number] = [92, 92, 92]
const BEGE: [number, number, number] = [245, 245, 220]
const CINZA_CLARO: [number, number, number] = [241, 241, 241]
const rgb = (hex: string): [number, number, number] => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16)) as [number, number, number]

const TROCAS: Record<string, string> = {
  '‘': "'", '’': "'", '‚': "'", '“': '"', '”': '"', '„': '"', '–': '-', '—': '-',
  '…': '...', '•': '-', ' ': ' ', ' ': ' ', ' ': ' ', 'Ł': 'L', 'ł': 'l', 'Œ': 'OE', 'œ': 'oe',
}

/** Texto que as fontes padrão do PDF conseguem desenhar: Latin-1, com trocas para aspas, travessões e letras de fora. */
export function textoPdf(s: string): string {
  let saida = ''
  for (const ch of s.normalize('NFC')) {
    const c = ch.codePointAt(0)!
    if ((c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff)) saida += ch
    else if (TROCAS[ch]) saida += TROCAS[ch]
    else if (c === 0x0a) saida += ' '
    else {
      const semAcento = ch.normalize('NFD').replace(/[̀-ͯ]/g, '')
      saida += [...semAcento].every((x) => x.codePointAt(0)! <= 0xff) && semAcento !== '' ? semAcento : '?'
    }
  }
  return saida
}

function novaPaginaSePreciso(doc: JsPdf, y: number, altura: number): number {
  if (y + altura <= PAGINA.altura - 18) return y
  doc.addPage()
  return PAGINA.margem
}

function legenda(doc: JsPdf, g: Grafico, x: number, y: number): void {
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7)
  let cx = x
  g.series.forEach((s, k) => {
    doc.setFillColor(...rgb(CORES_GRAFICO[k % CORES_GRAFICO.length]))
    doc.rect(cx, y - 2.2, 3, 3, 'F')
    doc.setTextColor(...TEXTO)
    const t = textoPdf(s.nome)
    doc.text(t, cx + 4, y)
    cx += 4 + doc.getTextWidth(t) + 5
  })
}

/** Desenha o gráfico e devolve a altura usada. */
function desenharGrafico(doc: JsPdf, g: Grafico, x: number, y: number): number {
  doc.setFont('times', 'bold')
  doc.setFontSize(12)
  doc.setTextColor(...TEXTO)
  doc.text(textoPdf(g.titulo), x, y + 4)
  if (graficoVazio(g)) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.setTextColor(...SUAVE)
    doc.text('Sem escalas no período.', x, y + 11)
    return 16
  }
  legenda(doc, g, x, y + 10)
  const topo = y + 14
  if (g.tipo === 'barras') {
    const rotuloL = 48
    const pontaL = 24
    const barraL = UTIL - rotuloL - pontaL
    const linha = 6
    const totais = g.categorias.map((_, k) => totalDaCategoria(g, k))
    const maximo = Math.max(1, ...totais)
    g.categorias.forEach((c, k) => {
      const yy = topo + k * linha
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(7.5)
      doc.setTextColor(...TEXTO)
      const rotulo = textoPdf(c.length > 30 ? `${c.slice(0, 29)}...` : c)
      doc.text(rotulo, x + rotuloL - 2, yy + 4, { align: 'right' })
      let cx = x + rotuloL
      g.series.forEach((s, j) => {
        const w = (s.valores[k] / maximo) * barraL
        if (w > 0) {
          doc.setFillColor(...rgb(CORES_GRAFICO[j % CORES_GRAFICO.length]))
          doc.rect(cx, yy + 1, w, linha - 2, 'F')
        }
        cx += w
      })
      doc.setFont('courier', 'normal')
      doc.setFontSize(7)
      doc.text(`${totais[k]} (${rotuloPercentual(percentual(g.series[0].valores[k], totais[k]))})`, cx + 1.5, yy + 4)
    })
    return 14 + g.categorias.length * linha + 4
  }
  // linhas
  const altura = 52
  const esq = 10
  const dir = 34
  const larguraUtil = UTIL - esq - dir
  const n = g.categorias.length
  const maximo = Math.max(1, ...g.series.flatMap((s) => s.valores))
  const passo = Math.max(1, Math.ceil(maximo / 4))
  const topoEixo = passo * 4
  const px = (k: number) => x + esq + (n === 1 ? larguraUtil / 2 : (k * larguraUtil) / (n - 1))
  const py = (v: number) => topo + altura - (v / topoEixo) * altura
  doc.setDrawColor(210, 210, 210)
  doc.setLineWidth(0.2)
  doc.setFont('courier', 'normal')
  doc.setFontSize(6.5)
  doc.setTextColor(...SUAVE)
  for (let k = 0; k <= 4; k++) {
    doc.line(x + esq, py(k * passo), x + esq + larguraUtil, py(k * passo))
    doc.text(String(k * passo), x + esq - 2, py(k * passo) + 1, { align: 'right' })
  }
  const pular = Math.max(1, Math.ceil(n / 12))
  g.categorias.forEach((c, k) => {
    if (k % pular === 0 || k === n - 1) doc.text(textoPdf(c), px(k), topo + altura + 5, { align: 'center' })
  })
  g.series.forEach((s, j) => {
    doc.setDrawColor(...rgb(CORES_GRAFICO[j % CORES_GRAFICO.length]))
    doc.setFillColor(...rgb(CORES_GRAFICO[j % CORES_GRAFICO.length]))
    doc.setLineWidth(j === 0 ? 0.8 : 0.5)
    for (let k = 1; k < n; k++) doc.line(px(k - 1), py(s.valores[k - 1]), px(k), py(s.valores[k]))
    s.valores.forEach((v, k) => doc.circle(px(k), py(v), j === 0 ? 0.8 : 0.6, 'F'))
  })
  const pontas = g.series.map((s, j) => ({ j, y: py(s.valores[n - 1] ?? 0), t: `${s.nome} ${s.valores[n - 1] ?? 0}` })).sort((a, b) => a.y - b.y)
  for (let k = 1; k < pontas.length; k++) if (pontas[k].y - pontas[k - 1].y < 3.5) pontas[k].y = pontas[k - 1].y + 3.5
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7)
  doc.setTextColor(...TEXTO)
  for (const p of pontas) doc.text(textoPdf(p.t), px(n - 1) + 2, p.y + 1)
  return 14 + altura + 10
}

export async function montarPdf(p: Pacote): Promise<Blob> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' })
  doc.setProperties({ title: textoPdf(`${p.titulo}, ${p.igreja}`), creator: textoPdf(p.igreja) })
  const m = PAGINA.margem
  let y = m

  // capa resumida: título, período, filtros e indicadores
  doc.setFillColor(...GRAFITE)
  doc.rect(0, 0, PAGINA.largura, 34, 'F')
  doc.setFont('courier', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(171, 171, 171)
  doc.text(textoPdf(p.igreja.toUpperCase()), m, 12)
  doc.setFont('times', 'bold')
  doc.setFontSize(22)
  doc.setTextColor(...BEGE)
  doc.text(textoPdf(p.titulo), m, 24)
  y = 44
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(...TEXTO)
  doc.text(textoPdf(textoPeriodo(p)), m, y)
  y += 5
  for (const linha of doc.splitTextToSize(textoPdf(`Filtros: ${p.filtros}`), UTIL) as string[]) {
    doc.text(linha, m, y)
    y += 5
  }
  if (p.aviso) {
    doc.setTextColor(...SUAVE)
    for (const linha of doc.splitTextToSize(textoPdf(p.aviso), UTIL) as string[]) {
      doc.text(linha, m, y)
      y += 5
    }
  }
  y += 3

  // cartões de indicadores, até 4 por linha
  const porLinha = 4
  const gap = 4
  const larguraCartao = (UTIL - gap * (porLinha - 1)) / porLinha
  p.cartoes.forEach((c, k) => {
    const cx = m + (k % porLinha) * (larguraCartao + gap)
    const cy = y + Math.floor(k / porLinha) * 26
    doc.setFillColor(255, 255, 255)
    doc.setDrawColor(210, 210, 210)
    doc.setLineWidth(0.2)
    doc.roundedRect(cx, cy, larguraCartao, 22, 2.5, 2.5, 'FD')
    doc.setFont('courier', 'normal')
    doc.setFontSize(6.5)
    doc.setTextColor(...SUAVE)
    doc.text(textoPdf(c.rotulo.toUpperCase()), cx + 3, cy + 5.5)
    doc.setFont('times', 'bold')
    doc.setFontSize(18)
    doc.setTextColor(...TEXTO)
    doc.text(String(c.valor), cx + 3, cy + 14.5)
    if (c.percentual !== undefined) {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(8)
      doc.text(rotuloPercentual(c.percentual), cx + 3, cy + 19.5)
    }
  })
  y += Math.ceil(p.cartoes.length / porLinha) * 26 + 4

  // gráficos
  for (const g of p.graficos) {
    const altura = graficoVazio(g) ? 16 : g.tipo === 'barras' ? 22 + g.categorias.length * 6 : 76
    y = novaPaginaSePreciso(doc, y, altura)
    y += desenharGrafico(doc, g, m, y) + 4
  }

  // tabelas
  for (const t of p.tabelas) {
    doc.addPage()
    y = m
    doc.setFont('times', 'bold')
    doc.setFontSize(14)
    doc.setTextColor(...TEXTO)
    doc.text(textoPdf(t.titulo), m, y + 4)
    y += 9
    if (t.linhas.length === 0) {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(9)
      doc.setTextColor(...SUAVE)
      doc.text('Sem escalas no período.', m, y + 2)
      continue
    }
    autoTable(doc, {
      startY: y,
      margin: { left: m, right: m, bottom: 18 },
      head: [t.colunas.map(textoPdf)],
      body: t.linhas.map((l) => l.map((c) => textoPdf(textoCelula(c)))),
      styles: { font: 'helvetica', fontSize: t.colunas.length > 8 ? 6.5 : 8, textColor: TEXTO, cellPadding: 1.6, overflow: 'linebreak' },
      headStyles: { fillColor: GRAFITE, textColor: BEGE, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: CINZA_CLARO },
    })
    if (t.nota) {
      const fim = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y
      const yy = novaPaginaSePreciso(doc, fim + 6, 8)
      doc.setFont('helvetica', 'italic')
      doc.setFontSize(8)
      doc.setTextColor(...SUAVE)
      for (const [k, linha] of (doc.splitTextToSize(textoPdf(t.nota), UTIL) as string[]).entries()) doc.text(linha, m, yy + k * 4)
    }
  }

  // rodapé: igreja, data e página
  const total = doc.getNumberOfPages()
  for (let k = 1; k <= total; k++) {
    doc.setPage(k)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(...SUAVE)
    doc.text(textoPdf(`${p.igreja}  |  gerado em ${textoGeradoEm(p)}`), m, PAGINA.altura - 8)
    doc.text(`Página ${k} de ${total}`, PAGINA.largura - m, PAGINA.altura - 8, { align: 'right' })
  }

  return new Blob([doc.output('arraybuffer')], { type: TIPO_ARQUIVO.pdf })
}
