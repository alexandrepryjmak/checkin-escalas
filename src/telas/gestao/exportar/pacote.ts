// O que vai para os três arquivos (Excel, PDF e PowerPoint): tudo já em texto e números, sem coordenadas,
// sem e-mails. Leve: as bibliotecas pesadas só carregam dentro de cada montador, por import dinâmico.
import { cartoesIndicadores, graficosDoPainel, indicadoresDoPeriodo, montarRelatorio, rotuloPeriodo, type BaseRelatorio, type Cartao, type Grafico, type IdRelatorio, type Tabela } from '../../../shared/relatorios'

export type Pacote = {
  igreja: string
  titulo: string
  periodo: { de: string; ate: string }
  /** Filtros escolhidos, em texto ("Sem filtros" quando não há). */
  filtros: string
  geradoEm: Date
  fuso: string
  cartoes: Cartao[]
  graficos: Grafico[]
  tabelas: Tabela[]
  /** Aviso de meses só com totais, quando houver. */
  aviso?: string
}

export type Formato = 'xlsx' | 'pdf' | 'pptx'

export const TIPO_ARQUIVO: Record<Formato, string> = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pdf: 'application/pdf',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
}

/** Só letras sem acento, dígitos e hífen, em minúsculas. */
export function paraNomeDeArquivo(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'igreja'
}

/** painel-<igreja>-<de>-a-<ate>.<ext> */
export function nomeDoArquivo(igreja: string, de: string, ate: string, formato: Formato): string {
  return `painel-${paraNomeDeArquivo(igreja)}-${paraNomeDeArquivo(de)}-a-${paraNomeDeArquivo(ate)}.${formato}`
}

/** Pacote a partir da base do relatório: cartões, os seis gráficos e as tabelas pedidas. */
export function montarPacote(a: {
  igreja: string
  titulo: string
  base: BaseRelatorio
  filtros: string
  relatorios: IdRelatorio[]
  aviso?: string
  geradoEm?: Date
}): Pacote {
  return {
    igreja: a.igreja,
    titulo: a.titulo,
    periodo: a.base.periodo,
    filtros: a.filtros,
    geradoEm: a.geradoEm ?? new Date(),
    fuso: a.base.fuso,
    // os cartões somam os totais guardados do período: são contagens agregadas, como o Volume
    cartoes: cartoesIndicadores(indicadoresDoPeriodo(a.base)),
    graficos: graficosDoPainel(a.base),
    tabelas: a.relatorios.map((id) => montarRelatorio(id, a.base)),
    aviso: a.aviso,
  }
}

/** "Período: 01/12/2025 a 08/12/2026" */
export const textoPeriodo = (p: Pacote) => `Período: ${rotuloPeriodo(p.periodo)}`

/** Data e hora da geração no fuso da igreja, "08/12/2026 às 15:04". */
export function textoGeradoEm(p: Pacote): string {
  const f = new Intl.DateTimeFormat('pt-BR', { timeZone: p.fuso, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  const partes = Object.fromEntries(f.formatToParts(p.geradoEm).map((x) => [x.type, x.value]))
  return `${partes.day}/${partes.month}/${partes.year} às ${partes.hour}:${partes.minute}`
}

export async function montarArquivo(formato: Formato, p: Pacote): Promise<Blob> {
  if (formato === 'xlsx') return (await import('./excel')).montarXlsx(p)
  if (formato === 'pdf') return (await import('./pdf')).montarPdf(p)
  return (await import('./pptx')).montarPptx(p)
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
