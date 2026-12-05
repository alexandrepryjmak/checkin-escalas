import type { Ministerio, Pessoa } from './gestao'
import { chaveMinisterio, emailValido, normalizarEmail } from './pessoas'

export type LinhaPessoa = { nome: string; email: string; ministerio: string }
export type ErroLinha = { linha: number; motivo: string }
export type ResultadoPlanilha = { validas: LinhaPessoa[]; erros: ErroLinha[] }

const MENSAGEM_ILEGIVEL = 'Não foi possível ler a planilha. Use um arquivo .xlsx.'

/** Cabeçalho sem acento, sem hífen e sem espaços, em minúsculas: "E-mail" e "email" viram a mesma chave. */
export function chave(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')
}

type Celula = unknown

/** Texto de uma célula do exceljs: texto, número, hiperlink, texto formatado ou fórmula. */
function textoDaCelula(valor: Celula): string {
  if (valor === null || valor === undefined) return ''
  if (typeof valor === 'string') return valor.trim()
  if (typeof valor === 'number' || typeof valor === 'boolean') return String(valor)
  if (valor instanceof Date) return valor.toISOString()
  if (typeof valor === 'object') {
    const o = valor as { text?: unknown; richText?: { text: string }[]; result?: unknown; hyperlink?: string }
    if (Array.isArray(o.richText)) return o.richText.map((t) => t.text).join('').trim()
    if (o.text !== undefined) return textoDaCelula(o.text)
    if (o.result !== undefined) return textoDaCelula(o.result)
    if (typeof o.hyperlink === 'string') return o.hyperlink.replace(/^mailto:/i, '').trim()
  }
  return ''
}

async function carregarExcelJS() {
  // carregado só quando alguém importa ou baixa o modelo: a biblioteca é grande
  const modulo = await import('exceljs')
  return modulo.default ?? modulo
}

/**
 * Lê a primeira aba de um .xlsx. A primeira linha é o cabeçalho (Nome, E-mail, Ministério, em qualquer ordem).
 * Os números de linha em erros são os da planilha (a primeira linha de dados é a 2).
 */
export async function lerPlanilhaPessoas(arquivo: ArrayBuffer): Promise<ResultadoPlanilha> {
  const ExcelJS = await carregarExcelJS()
  const livro = new ExcelJS.Workbook()
  try {
    await livro.xlsx.load(arquivo)
  } catch {
    throw new Error(MENSAGEM_ILEGIVEL)
  }
  const aba = livro.worksheets[0]
  const resultado: ResultadoPlanilha = { validas: [], erros: [] }
  if (!aba || aba.rowCount === 0) return resultado

  let colNome = 0
  let colEmail = 0
  let colMinisterio = 0
  aba.getRow(1).eachCell({ includeEmpty: false }, (cel, col) => {
    const k = chave(textoDaCelula(cel.value))
    if (k === 'nome') colNome = col
    else if (k === 'email') colEmail = col
    else if (k === 'ministerio') colMinisterio = col
  })
  if (!colNome || !colEmail) {
    resultado.erros.push({ linha: 1, motivo: 'cabeçalho sem as colunas Nome e E-mail' })
    return resultado
  }

  const vistos = new Set<string>()
  aba.eachRow({ includeEmpty: false }, (linha, numero) => {
    if (numero === 1) return
    const nome = textoDaCelula(linha.getCell(colNome).value)
    const bruto = textoDaCelula(linha.getCell(colEmail).value)
    const ministerio = colMinisterio ? textoDaCelula(linha.getCell(colMinisterio).value) : ''
    if (nome === '' && bruto === '' && ministerio === '') return
    if (nome === '') return void resultado.erros.push({ linha: numero, motivo: 'sem nome' })
    const email = normalizarEmail(bruto)
    if (!emailValido(email)) return void resultado.erros.push({ linha: numero, motivo: 'e-mail inválido' })
    if (vistos.has(email)) return void resultado.erros.push({ linha: numero, motivo: 'repetido' })
    vistos.add(email)
    resultado.validas.push({ nome, email, ministerio })
  })
  return resultado
}

/** Planilha modelo: os três cabeçalhos e uma linha de exemplo inventada. */
export async function modeloPlanilhaPessoas(): Promise<ArrayBuffer> {
  const ExcelJS = await carregarExcelJS()
  const livro = new ExcelJS.Workbook()
  const aba = livro.addWorksheet('Pessoas')
  aba.addRow(['Nome', 'E-mail', 'Ministério'])
  aba.addRow(['Elisa Martins', 'elisa.martins@exemplo.com', 'Recepção'])
  aba.getRow(1).font = { bold: true }
  aba.columns = [{ width: 28 }, { width: 36 }, { width: 24 }]
  return (await livro.xlsx.writeBuffer()) as ArrayBuffer
}

export type LinhaPrevia = LinhaPessoa & { situacao: 'novo' | 'ja_cadastrado' }

export type PreviaImportacao = {
  linhas: LinhaPrevia[]
  /** Ministérios citados na planilha que ainda não existem (um nome por ministério, sem repetir). */
  ministeriosNovos: string[]
  /** Linhas que serão gravadas: as novas. */
  novas: LinhaPessoa[]
}

/** Cruza as linhas válidas com o que a igreja já tem: e-mail existente é pulado, ministério inexistente é listado. */
export function prepararImportacao(validas: LinhaPessoa[], pessoas: Pessoa[], ministerios: Ministerio[]): PreviaImportacao {
  const emails = new Set(pessoas.map((p) => normalizarEmail(p.email)))
  const linhas = validas.map<LinhaPrevia>((l) => ({ ...l, situacao: emails.has(l.email) ? 'ja_cadastrado' : 'novo' }))
  const novas = linhas.filter((l) => l.situacao === 'novo').map(({ nome, email, ministerio }) => ({ nome, email, ministerio }))
  const conhecidos = new Set(ministerios.map((m) => chaveMinisterio(m.nome)))
  const novos = new Map<string, string>()
  for (const l of novas) {
    const k = chaveMinisterio(l.ministerio)
    if (l.ministerio !== '' && !conhecidos.has(k) && !novos.has(k)) novos.set(k, l.ministerio)
  }
  return { linhas, ministeriosNovos: [...novos.values()], novas }
}
