import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import ExcelJS from 'exceljs'

// Painel de indicadores sobre o histórico inventado da demonstração (até ontem) e os totais guardados de
// dois meses mais antigos. Relógio: terça, 08/12/2026, 12h00 em São Paulo.
const AGORA = new Date('2026-12-08T15:00:00Z')

const menu = (page: Page) => page.getByRole('navigation', { name: 'Menu principal' })
const irPara = (page: Page, rotulo: string) => menu(page).getByRole('link', { name: rotulo, exact: true }).click()
const perfil = (page: Page, p: string) => page.getByLabel('Perfil de demonstração').selectOption(p)
const cartao = (page: Page, rotulo: string) => page.getByTestId('indicadores').getByRole('listitem').filter({ hasText: rotulo })
const PROIBIDAS = /check-?in|check-?out|atrasad|falta|ausente|fora do local|sem resposta/i

async function abrir(page: Page, p: string) {
  await page.clock.install({ time: AGORA })
  await page.goto('/?demo=1')
  await perfil(page, p)
  await irPara(page, 'Painel')
  await expect(page.getByRole('heading', { name: 'Painel', exact: true })).toBeVisible()
  await expect(page.getByTestId('indicadores')).toBeVisible()
}

async function baixarTres(page: Page, nomeEsperado: string) {
  const arquivos: Record<string, string> = {}
  for (const [rotulo, ext] of [['Baixar PDF', 'pdf'], ['Baixar Excel', 'xlsx'], ['Baixar PowerPoint', 'pptx']] as const) {
    const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: rotulo }).click()])
    expect(d.suggestedFilename()).toBe(`${nomeEsperado}.${ext}`)
    arquivos[ext] = await d.path()
  }
  const pdf = await readFile(arquivos.pdf)
  expect(pdf.subarray(0, 4).toString()).toBe('%PDF')
  const pptx = await readFile(arquivos.pptx)
  expect(pptx.subarray(0, 2).toString()).toBe('PK')
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.readFile(arquivos.xlsx)
  return wb
}

test('admin: cartões, aviso dos meses só com totais, seis gráficos com tabela equivalente, filtro e os três arquivos', async ({ page }) => {
  await abrir(page, 'admin')
  await expect(page.getByLabel('De', { exact: true })).toHaveValue('2026-01-01')
  await expect(page.getByLabel('Até', { exact: true })).toHaveValue('2026-12-08')
  await expect(page.getByText('Os meses jan/2026 e fev/2026 só têm totais guardados')).toBeVisible()
  for (const r of ['Escalados', 'No horário', 'Depois do início', 'Longe do local', 'Sem confirmação', 'A acontecer']) await expect(cartao(page, r)).toBeVisible()
  await expect(cartao(page, 'No horário')).toContainText('%')
  for (const id of ['evolucao', 'ministerio', 'tipo_evento', 'tipo_escala', 'funcao', 'local']) {
    await expect(page.getByTestId(`grafico-${id}`).locator('svg[role="img"]')).toBeVisible()
  }
  await expect(page.getByTestId('grafico-evolucao')).toContainText('Evolução por mês')
  // tabela equivalente
  await page.getByTestId('grafico-ministerio').getByText('Ver tabela').click()
  await expect(page.getByRole('table', { name: 'Tabela: Por ministério' }).getByRole('row')).toHaveCount(4)
  expect((await page.locator('main').innerText()).match(PROIBIDAS)?.[0] ?? null).toBeNull()

  // filtro de unidade: Acolhimento só tem a Recepção
  const escaladosAntes = await cartao(page, 'Escalados').locator('.indicador-valor').innerText()
  await page.getByRole('combobox', { name: 'Unidade', exact: true }).selectOption({ label: 'Campus Centro / Acolhimento' })
  await expect(cartao(page, 'Escalados').locator('.indicador-valor')).not.toHaveText(escaladosAntes)
  await expect(page.getByTestId('grafico-ministerio').locator('svg text').filter({ hasText: 'Louvor' })).toHaveCount(0)
  await expect(page.getByTestId('grafico-ministerio').locator('svg text').filter({ hasText: 'Recepção' })).toHaveCount(1)

  // mês passado: semanas, sem aviso de totais
  await page.getByRole('button', { name: 'Mês passado', exact: true }).click()
  await expect(page.getByLabel('De', { exact: true })).toHaveValue('2026-11-01')
  await expect(page.getByTestId('grafico-evolucao')).toContainText('Evolução por semana')
  await expect(page.getByText('só têm totais guardados')).toHaveCount(0)

  const wb = await baixarTres(page, 'painel-transforme-2026-11-01-a-2026-11-30')
  expect(wb.worksheets.map((w) => w.name)).toEqual(['Indicadores', 'Volume', 'Por ministério', 'Por tipo de evento', 'Por tipo de escala', 'Por função', 'Por local'])
  const ind: string[] = []
  wb.getWorksheet('Indicadores')!.eachRow((r) => ind.push((r.values as unknown[]).slice(1).join('|')))
  expect(ind.join('\n')).toContain('Filtros: Unidade: Campus Centro / Acolhimento')
  const ministerios: string[] = []
  wb.getWorksheet('Por ministério')!.eachRow((r) => ministerios.push(String((r.values as unknown[])[2])))
  expect(ministerios).toEqual(['Ministério', 'Recepção'])
})

test('líder: só o que lidera nos filtros, nos gráficos e nos arquivos', async ({ page }) => {
  await abrir(page, 'lider')
  await expect(page.getByRole('combobox', { name: 'Ministério', exact: true }).locator('option')).toHaveText(['Todos os ministérios', 'Louvor'])
  // unidades: só as que têm o Louvor abaixo
  await expect(page.getByRole('combobox', { name: 'Unidade', exact: true }).locator('option')).toHaveText(['Todas as unidades', 'Campus Centro', 'Campus Centro / Culto', 'Campus Centro / Culto / Música'])
  await expect(page.getByRole('combobox', { name: 'Função', exact: true }).locator('option')).toHaveText(['Todas as funções', 'Bateria (Louvor)', 'Guitarra (Louvor)', 'Teclado (Louvor)', 'Vocal (Louvor)'])
  await expect(page.getByTestId('grafico-ministerio').locator('svg text').filter({ hasText: /Recepção|Mídia/ })).toHaveCount(0)

  await page.getByRole('combobox', { name: 'Função', exact: true }).selectOption({ label: 'Vocal (Louvor)' })
  await expect(page.getByTestId('grafico-funcao').locator('svg text').filter({ hasText: 'Guitarra' })).toHaveCount(0)
  const wb = await baixarTres(page, 'painel-transforme-2026-01-01-a-2026-12-08')
  const tudo: string[] = []
  for (const w of wb.worksheets) w.eachRow((r) => (r.values as unknown[]).forEach((v) => v != null && tudo.push(String(v))))
  const texto = tudo.join('\n')
  expect(texto).toContain('Louvor')
  expect(texto).not.toMatch(/Recepção|Mídia|@/)
})

test('período sem escalas: cartões zerados, percentual sem dados e gráficos vazios legíveis', async ({ page }) => {
  await abrir(page, 'consulta')
  await page.getByLabel('De', { exact: true }).fill('2027-03-01')
  await page.getByLabel('Até', { exact: true }).fill('2027-03-31')
  await expect(page.getByText('Nenhuma escala neste período.')).toBeVisible()
  await expect(cartao(page, 'Escalados')).toContainText('0')
  await expect(cartao(page, 'No horário')).toContainText('sem dados')
  await expect(page.getByTestId('grafico-local')).toContainText('Sem escalas no período.')
  await expect(page.locator('main')).not.toContainText('NaN')
  await baixarTres(page, 'painel-transforme-2027-03-01-a-2027-03-31')
})

test('cartão Escalados do painel bate com o total do Volume, com os meses só de totais', async ({ page }) => {
  await abrir(page, 'admin')
  const escalados = Number(await cartao(page, 'Escalados').locator('.indicador-valor').innerText())
  await irPara(page, 'Relatórios')
  await page.getByRole('group', { name: 'Relatório' }).getByRole('button', { name: 'Volume', exact: true }).click()
  const totais = page.getByRole('table', { name: 'Volume' }).getByRole('row').filter({ hasText: 'Total de' })
  let soma = 0
  for (const r of await totais.all()) soma += Number(await r.getByRole('cell').nth(1).innerText())
  expect(soma).toBeGreaterThan(0)
  expect(escalados).toBe(soma)
})
