// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { FILTROS_VAZIOS } from '../../../shared/indicadores'
import { REGRAS_PADRAO } from '../../../shared/regras'
import { descreverFiltros, RELATORIOS, type BaseRelatorio, type ItemRelatorio, type Nomes } from '../../../shared/relatorios'
import { montarXlsx, nomeDeAba } from './excel'
import { montarPacote, nomeDoArquivo, paraNomeDeArquivo } from './pacote'
import { montarPdf, textoPdf } from './pdf'
import { LINHAS_POR_SLIDE, MAX_SLIDES_POR_TABELA, montarPptx, pedacos } from './pptx'

const H = 3600_000
const AGORA = new Date('2026-12-08T15:00:00Z')
const PROIBIDAS = /atrasad|falta|ausente|fora do local|sem resposta|check-?in/i

const nomes: Nomes = {
  eventos: [{ id: 'e1', nome: 'Ação de Graças: "Celebração" & Ceia', tipoEventoId: 't1' }],
  locais: [{ id: 'l1', nome: 'Templo São João d’Ávila' }],
  ministerios: [{ id: 'm1', nome: 'Música & Louvor', unidadeId: 'u1' }],
  unidades: [{ id: 'u1', nivelId: 'n1', paiId: null, nome: 'Campus Ilha – Centro' }],
  pessoas: [
    { id: 'p1', nome: 'Íris Gonçalves' },
    { id: 'p2', nome: 'Raí Müller' },
    { id: 'p3', nome: 'Łukasz Nowak' },
    { id: 'p4', nome: 'Zoë Ñuñez <script>' },
  ],
  funcoes: [{ id: 'f1', nome: 'Violão/Voz', ministerioId: 'm1' }],
  tiposEvento: [{ id: 't1', nome: 'Culto de domingo' }],
  tiposEscala: [],
}

function item(entrada: ItemRelatorio['entrada'], dias: number, vinculoId: string, extra: Partial<ItemRelatorio> = {}): ItemRelatorio {
  const inicio = new Date(AGORA.getTime() - dias * 24 * H)
  return { inicio, fim: new Date(inicio.getTime() + 2 * H), entrada, vinculoId, ministerioId: 'm1', eventoId: 'e1', localId: 'l1', funcaoId: 'f1', tipoEscalaId: null, saida: 'confirmada', entradaEm: inicio, distanciaM: null, ...extra }
}

const itens: ItemRelatorio[] = []
for (let d = 1; d <= 30; d++) {
  itens.push(item('presente', d, 'p1'), item('atrasado', d, 'p2'), item(d % 2 ? 'fora_do_local' : 'sem_resposta', d, 'p3', { distanciaM: 1200 }), item('presente', d, 'p4'))
}
const base: BaseRelatorio = { fuso: 'America/Sao_Paulo', regras: REGRAS_PADRAO, agora: AGORA, periodo: { de: '2026-11-01', ate: '2026-12-31' }, itens, totais: [], nomes }
const pacote = montarPacote({
  igreja: 'Igreja Batista São José & Cia',
  titulo: 'Painel de chegada',
  base,
  filtros: descreverFiltros({ ...FILTROS_VAZIOS, unidadeId: 'u1' }, nomes),
  relatorios: RELATORIOS.map((r) => r.id),
  aviso: 'Meses só com totais: out/2026.',
  geradoEm: AGORA,
})
const vazio = montarPacote({ igreja: 'Transforme', titulo: 'Painel', base: { ...base, itens: [] }, filtros: 'Sem filtros', relatorios: RELATORIOS.map((r) => r.id), geradoEm: AGORA })
const soFuturo = montarPacote({ igreja: 'Transforme', titulo: 'Painel', base: { ...base, itens: [item('aguardando', -3, 'p1')] }, filtros: 'Sem filtros', relatorios: RELATORIOS.map((r) => r.id), geradoEm: AGORA })

const bytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer())

describe('nomes', () => {
  it('arquivo: painel-<igreja>-<de>-a-<ate>.<ext>, só letras, dígitos e hífen', () => {
    expect(nomeDoArquivo('Igreja Batista São José & Cia', '2026-11-01', '2026-12-31', 'pdf')).toBe('painel-igreja-batista-sao-jose-cia-2026-11-01-a-2026-12-31.pdf')
    expect(paraNomeDeArquivo('  Ação/Çã!!  ')).toBe('acao-ca')
    expect(paraNomeDeArquivo('🙂')).toBe('igreja')
  })
  it('aba do Excel: até 31 caracteres, sem caracteres proibidos, sem repetir', () => {
    const usados = new Set<string>()
    expect(nomeDeAba('Por tipo: evento/escala [teste]*?', usados)).toBe('Por tipo evento escala teste')
    expect(nomeDeAba('Por tipo: evento/escala [teste]*?', usados)).toBe('Por tipo evento escala teste 2')
    expect(nomeDeAba('x'.repeat(40), usados)).toHaveLength(31)
  })
  it('texto do PDF: acentos do português ficam; o que as fontes padrão não desenham vira equivalente', () => {
    expect(textoPdf('Íris Gonçalves, ação, côrtes, Müller')).toBe('Íris Gonçalves, ação, côrtes, Müller')
    expect(textoPdf('Łukasz “Nowak” – d’Ávila…')).toBe('Lukasz "Nowak" - d\'Ávila...')
    expect(textoPdf('ő 😀')).toBe('o ?')
  })
  it('tabelas do PowerPoint em pedaços de até 12 linhas', () => {
    expect(LINHAS_POR_SLIDE).toBe(12)
    expect(pedacos(Array.from({ length: 25 }, (_, k) => k)).map((p) => p.length)).toEqual([12, 12, 1])
    expect(pedacos([])).toEqual([[]])
  })
})

describe('Excel', () => {
  it('abre de novo com exceljs: indicadores e uma aba por relatório, cabeçalho grafite e bege, acentos intactos', async () => {
    const { Workbook } = await import('exceljs')
    const wb = new Workbook()
    await wb.xlsx.load((await bytes(await montarXlsx(pacote))).buffer as ArrayBuffer)
    expect(wb.worksheets.map((w) => w.name)).toEqual(['Indicadores', 'Chegada', 'Volume', 'Por tipo de evento', 'Por tipo de escala', 'Por ministério', 'Por função', 'Por local', 'Por pessoa'])
    const pessoa = wb.getWorksheet('Por pessoa')!
    expect((pessoa.getRow(1).values as unknown[]).slice(1)).toEqual(['Pessoa', 'Escalas', 'No horário', 'No horário (%)', 'Depois do início', 'Depois do início (%)', 'Longe do local', 'Longe do local (%)', 'Sem confirmação', 'Sem confirmação (%)', 'A acontecer'])
    const cab = pessoa.getRow(1).getCell(1)
    expect((cab.fill as { fgColor: { argb: string } }).fgColor.argb).toBe('FF141414')
    expect((cab.font as { color: { argb: string } }).color.argb).toBe('FFF5F5DC')
    expect((pessoa.getRow(2).values as unknown[]).slice(1, 5)).toEqual(['Íris Gonçalves', 30, 30, 1])
    expect(pessoa.getRow(2).getCell(4).numFmt).toBe('0%')
    expect(pessoa.getColumn(1).width).toBeGreaterThan(10)
    const tudo: string[] = []
    for (const w of wb.worksheets) w.eachRow((r) => (r.values as unknown[]).forEach((v) => v != null && tudo.push(String(v))))
    const texto = tudo.join('\n')
    expect(texto).toContain('Zoë Ñuñez <script>')
    expect(texto).toContain('Ação de Graças: "Celebração" & Ceia')
    expect(texto).toContain('A cerca de 1,2 km do local')
    expect(texto).not.toMatch(/@|-26\.|-48\.|lat|lng/)
    expect(texto.match(PROIBIDAS)?.[0] ?? null).toBeNull()
  })
  it('período vazio e só futuro: abre e diz sem dados', async () => {
    for (const p of [vazio, soFuturo]) {
      const { Workbook } = await import('exceljs')
      const wb = new Workbook()
      await wb.xlsx.load((await bytes(await montarXlsx(p))).buffer as ArrayBuffer)
      const ind = wb.getWorksheet('Indicadores')!
      const linhas: string[] = []
      ind.eachRow((r) => linhas.push((r.values as unknown[]).slice(1).join('|')))
      expect(linhas.join('\n')).toContain('No horário|0|sem dados')
      expect(linhas.join('\n')).not.toMatch(/NaN|Infinity/)
    }
  })
})

describe('PDF', () => {
  it('começa com %PDF, tem várias páginas, título, rodapé e nomes acentuados', async () => {
    const b = await bytes(await montarPdf(pacote))
    const texto = new TextDecoder('latin1').decode(b)
    expect(texto.startsWith('%PDF')).toBe(true)
    expect(texto).toMatch(/\/Type \/Page\b/)
    expect((texto.match(/\/Type \/Page\b/g) ?? []).length).toBeGreaterThan(3)
    expect(texto).toContain('Painel de chegada')
    expect(texto).toContain('Íris Gonçalves')
    expect(texto).toContain('Lukasz Nowak')
    expect(texto).toMatch(/P.gina 1 de \d+/)
    expect(texto.match(PROIBIDAS)?.[0] ?? null).toBeNull()
  })
  it('período vazio e só futuro saem legíveis, sem NaN', async () => {
    for (const p of [vazio, soFuturo]) {
      const texto = new TextDecoder('latin1').decode(await bytes(await montarPdf(p)))
      expect(texto.startsWith('%PDF')).toBe(true)
      expect(texto).toContain('Sem escalas no per')
      expect(texto).not.toMatch(/NaN|Infinity/)
    }
  })
})

describe('PowerPoint', () => {
  async function abrir(p: typeof pacote) {
    const JSZip = (await import('jszip')).default
    return JSZip.loadAsync(await bytes(await montarPptx(p)))
  }
  it('é um zip com capa, indicadores, um slide por gráfico (nativo) e tabelas de até 12 linhas', async () => {
    const zip = await abrir(pacote)
    const slides = Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    const graficos = Object.keys(zip.files).filter((n) => /^ppt\/charts\/chart\d+\.xml$/.test(n))
    expect(graficos).toHaveLength(6)
    // capa + indicadores + 6 gráficos + tabelas (chegada: 120 linhas, cortada em 5 slides; demais: 1 cada)
    const tabelas = pacote.tabelas.reduce((s, t) => s + Math.min(MAX_SLIDES_POR_TABELA, pedacos(t.linhas).length), 0)
    expect(slides).toHaveLength(2 + 6 + tabelas)
    const pres = await zip.file('ppt/presentation.xml')!.async('string')
    expect(pres).toContain('cx="9144000" cy="5143500"') // 16:9
    const capa = await zip.file('ppt/slides/slide1.xml')!.async('string')
    expect(capa).toContain('Painel de chegada')
    expect(capa).toContain('Igreja Batista São José &amp; Cia'.toUpperCase().replace('&AMP;', '&amp;'))
    expect(capa).toContain('141414')
    let tudo = ''
    for (const s of slides) tudo += await zip.file(s)!.async('string')
    expect(tudo).toContain('Íris Gonçalves')
    expect(tudo).toContain('Zoë Ñuñez &lt;script&gt;')
    expect(tudo).toContain('Georgia')
    expect(tudo).toContain('F5F5DC')
    expect(tudo).toContain('Mostrando 60 de 120 linhas. Lista completa no Excel ou no PDF.')
    const grafico = await zip.file('ppt/charts/chart1.xml')!.async('string')
    expect(grafico).toMatch(/<c:showVal val="1"\/>/)
    expect(tudo.match(PROIBIDAS)?.[0] ?? null).toBeNull()
  })
  it('período vazio: slides legíveis, sem gráfico nem NaN', async () => {
    const zip = await abrir(vazio)
    let tudo = ''
    for (const s of Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))) tudo += await zip.file(s)!.async('string')
    expect(tudo).toContain('Sem escalas no período.')
    expect(tudo).not.toMatch(/NaN|Infinity/)
    expect(Object.keys(zip.files).filter((n) => /^ppt\/charts\/chart\d+\.xml$/.test(n))).toHaveLength(0)
  })
})

describe('Excel com volume', () => {
  it('5.000 linhas de Chegada saem em tempo razoável (custo linear)', async () => {
    const muitos: ItemRelatorio[] = []
    for (let k = 0; k < 5000; k++) muitos.push(item(k % 3 ? 'presente' : 'fora_do_local', 1 + (k % 300), ['p1', 'p2', 'p3', 'p4'][k % 4], { eventoId: 'e1', localId: 'l1', distanciaM: 800, inicio: new Date(AGORA.getTime() - (k + 1) * 3600_000), fim: new Date(AGORA.getTime() - k * 3600_000) }))
    const p = montarPacote({ igreja: 'Transforme', titulo: 'Relatórios', base: { ...base, periodo: { de: '2026-01-01', ate: '2026-12-31' }, itens: muitos }, filtros: 'Sem filtros', relatorios: ['chegada', 'pessoa'], geradoEm: AGORA })
    expect(p.tabelas[0].linhas).toHaveLength(5000)
    const t0 = performance.now()
    const blob = await montarXlsx(p)
    expect(performance.now() - t0).toBeLessThan(3000)
    expect(blob.size).toBeGreaterThan(10_000)
  }, 20_000)
})
