import type { PresencaPessoa } from '../../shared/resumo'

/** Uma linha do detalhe, já em texto: sem coordenadas e sem e-mails por construção. */
export type LinhaDetalhe = {
  data: string
  inicio: string
  fim: string
  evento: string
  local: string
  ministerio: string
  pessoa: string
  entrada: string
  saida: string
}

export const CABECALHO_RESUMO = ['Pessoa', 'Escalas', 'Presentes', 'Atrasados', 'Faltas', 'Presença (%)']
export const CABECALHO_DETALHE = ['Data', 'Início', 'Fim', 'Evento', 'Local', 'Ministério', 'Pessoa', 'Entrada', 'Saída']

export function nomeDoArquivo(de: string, ate: string): string {
  return `relatorio-presenca-${de}-a-${ate}.xlsx`
}

/** Monta o .xlsx com as planilhas Resumo e Detalhe. O exceljs só é baixado quando a pessoa exporta. */
export async function montarXlsx(resumo: PresencaPessoa[], detalhe: LinhaDetalhe[]): Promise<Blob> {
  const { Workbook } = await import('exceljs')
  const wb = new Workbook()
  const a = wb.addWorksheet('Resumo')
  a.addRow(CABECALHO_RESUMO).font = { bold: true }
  for (const p of resumo) a.addRow([p.nome, p.escalas, p.presentes, p.atrasados, p.faltas, p.percentual])
  a.columns = [{ width: 32 }, { width: 10 }, { width: 11 }, { width: 11 }, { width: 9 }, { width: 14 }]
  const d = wb.addWorksheet('Detalhe')
  d.addRow(CABECALHO_DETALHE).font = { bold: true }
  for (const l of detalhe) d.addRow([l.data, l.inicio, l.fim, l.evento, l.local, l.ministerio, l.pessoa, l.entrada, l.saida])
  d.columns = [{ width: 12 }, { width: 8 }, { width: 8 }, { width: 28 }, { width: 22 }, { width: 18 }, { width: 28 }, { width: 18 }, { width: 22 }]
  const bytes = await wb.xlsx.writeBuffer()
  return new Blob([bytes as ArrayBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}

/** Entrega o arquivo ao navegador. */
export function baixar(blob: Blob, nome: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
