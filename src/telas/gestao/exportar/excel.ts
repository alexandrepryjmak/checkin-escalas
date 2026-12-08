import { ehContagem, type Celula, type Tabela } from '../../../shared/relatorios'
import { TIPO_ARQUIVO, textoGeradoEm, textoPeriodo, type Pacote } from './pacote'

const GRAFITE = 'FF141414'
const BEGE = 'FFF5F5DC'

/** Nome de aba válido no Excel: até 31 caracteres, sem : \ / ? * [ ], sem repetir. */
export function nomeDeAba(titulo: string, usados: Set<string>): string {
  const base = titulo.replace(/[:\\/?*[\]]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 31) || 'Planilha'
  let nome = base
  for (let k = 2; usados.has(nome.toLowerCase()); k++) nome = `${base.slice(0, 31 - String(k).length - 1)} ${k}`
  usados.add(nome.toLowerCase())
  return nome
}

/** Quais colunas têm contagem com percentual (calculado uma vez por tabela). */
function colunasComPct(t: Tabela): boolean[] {
  const tem = t.colunas.map(() => false)
  for (const l of t.linhas) l.forEach((c, k) => { if (ehContagem(c)) tem[k] = true })
  return tem
}

/** Colunas de contagem com percentual viram duas: o número e o percentual (fração com formato 0%). */
function expandirColunas(t: Tabela, temPct: boolean[]): { cabecalho: string[]; percentual: boolean[] } {
  const cabecalho: string[] = []
  const percentual: boolean[] = []
  t.colunas.forEach((c, k) => {
    cabecalho.push(c)
    percentual.push(false)
    if (temPct[k]) {
      cabecalho.push(`${c} (%)`)
      percentual.push(true)
    }
  })
  return { cabecalho, percentual }
}

function expandirLinha(linha: Celula[], temPct: boolean[]): (string | number | null)[] {
  const saida: (string | number | null)[] = []
  linha.forEach((c, k) => {
    if (ehContagem(c)) {
      saida.push(c.n)
      saida.push(c.p === null ? 'sem dados' : c.p / 100)
    } else {
      saida.push(c)
      if (temPct[k]) saida.push(null)
    }
  })
  return saida
}

/** Uma aba de indicadores e uma por relatório, cabeçalho grafite com texto bege e larguras ajustadas. */
export async function montarXlsx(p: Pacote): Promise<Blob> {
  const { Workbook } = await import('exceljs')
  const wb = new Workbook()
  wb.creator = p.igreja
  wb.created = p.geradoEm
  const usados = new Set<string>()

  const cabecalho = (linha: { eachCell: (f: (c: { fill: unknown; font: unknown; alignment: unknown }) => void) => void }) =>
    linha.eachCell((c) => {
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GRAFITE } }
      c.font = { bold: true, color: { argb: BEGE } }
      c.alignment = { vertical: 'middle', wrapText: true }
    })

  // indicadores
  const ind = wb.addWorksheet(nomeDeAba('Indicadores', usados))
  ind.addRow([p.titulo]).font = { bold: true, size: 14 }
  ind.addRow([p.igreja])
  ind.addRow([textoPeriodo(p)])
  ind.addRow([`Filtros: ${p.filtros}`])
  ind.addRow([`Gerado em ${textoGeradoEm(p)}`])
  if (p.aviso) ind.addRow([p.aviso])
  ind.addRow([])
  cabecalho(ind.addRow(['Indicador', 'Quantidade', 'Percentual']))
  for (const c of p.cartoes) {
    const r = ind.addRow([c.rotulo, c.valor, c.percentual === undefined ? null : c.percentual === null ? 'sem dados' : c.percentual / 100])
    r.getCell(3).numFmt = '0%'
  }
  ind.columns = [{ width: 28 }, { width: 14 }, { width: 14 }]

  for (const t of p.tabelas) {
    const aba = wb.addWorksheet(nomeDeAba(t.titulo, usados), { views: [{ state: 'frozen', ySplit: 1 }] })
    // linear no número de linhas: o vetor de percentuais e as linhas expandidas são calculados uma vez
    const temPct = colunasComPct(t)
    const { cabecalho: colunas, percentual } = expandirColunas(t, temPct)
    const expandidas = t.linhas.map((l) => expandirLinha(l, temPct))
    cabecalho(aba.addRow(colunas))
    for (const l of expandidas) {
      const r = aba.addRow(l)
      percentual.forEach((pct, k) => {
        if (pct) r.getCell(k + 1).numFmt = '0%'
      })
    }
    if (t.nota) {
      aba.addRow([])
      aba.addRow([t.nota]).font = { italic: true }
    }
    const larguras = colunas.map((c) => c.length)
    for (const l of expandidas) l.forEach((v, k) => { larguras[k] = Math.max(larguras[k], String(v ?? '').length) })
    aba.columns = larguras.map((maior) => ({ width: Math.min(48, Math.max(10, maior + 2)) }))
  }

  const bytes = await wb.xlsx.writeBuffer()
  return new Blob([bytes as ArrayBuffer], { type: TIPO_ARQUIVO.xlsx })
}
