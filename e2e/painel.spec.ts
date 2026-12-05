import { test, expect, type Page } from '@playwright/test'
import ExcelJS from 'exceljs'

// Relógio controlado: domingo, 10/01/2027, 16h00 em São Paulo (19h00 UTC). Culto das 18h às 20h:
// a janela abre às 17h30, a tolerância vai até 18h15 e a janela fecha às 19h00.
const INICIO_TESTE = new Date('2027-01-10T19:00:00Z')
const TEMPLO = { latitude: -26.2433, longitude: -48.6384 }
// cerca de 2 km ao sul do templo
const LONGE = { latitude: -26.2613, longitude: -48.6384 }

const menu = (page: Page) => page.getByRole('navigation', { name: 'Menu principal' })
const irPara = (page: Page, rotulo: string) => menu(page).getByRole('link', { name: rotulo, exact: true }).click()
const perfil = (page: Page, p: string) => page.getByLabel('Perfil de demonstração').selectOption(p)
const linha = (page: Page, nome: string) => page.getByTestId('pessoa-linha').filter({ hasText: nome })

declare global {
  interface Window {
    __demo?: {
      checkin(nome: string, lat: number, lng: number): Promise<void>
      checkout(nome: string): Promise<void>
    }
  }
}
const checkin = (page: Page, nome: string, ponto: { latitude: number; longitude: number }) =>
  page.evaluate(([n, la, ln]) => window.__demo!.checkin(n as string, la as number, ln as number), [nome, ponto.latitude, ponto.longitude])

async function agendar(page: Page, ministerio: string, pessoas: string[], localNome = 'Templo principal') {
  const form = page.getByRole('form', { name: 'Nova escala' })
  const lista = (nome: string) => form.getByRole('combobox', { name: nome, exact: true })
  const existe = (await lista('Evento').locator('option').allTextContents()).includes('Culto de domingo, 18h')
  if (existe) await lista('Evento').selectOption({ label: 'Culto de domingo, 18h' })
  else {
    await lista('Evento').selectOption({ label: 'Novo evento' })
    await form.getByRole('textbox', { name: 'Nome do novo evento' }).fill('Culto de domingo, 18h')
  }
  await lista('Local').selectOption({ label: localNome })
  await form.getByRole('textbox', { name: 'Data', exact: true }).fill('2027-01-10')
  await form.getByRole('textbox', { name: 'Início', exact: true }).fill('18:00')
  await form.getByRole('textbox', { name: 'Fim', exact: true }).fill('20:00')
  await lista('Ministério').selectOption({ label: ministerio })
  for (const p of pessoas) await form.getByRole('checkbox', { name: p, exact: true }).check()
  await form.getByRole('button', { name: 'Criar escala' }).click()
  await expect(page.getByRole('status')).toContainText('Escala criada')
}

/** O administrador cadastra Gabriela Alves no Louvor e escala Louvor (Diego, Bruno, Gabriela) e Recepção (Elisa). */
async function prepararCulto(page: Page) {
  await page.clock.install({ time: INICIO_TESTE })
  await page.goto('/?demo=1&e2e=1')
  await irPara(page, 'Configurações')
  await page.getByRole('navigation', { name: 'Configurações' }).getByRole('link', { name: 'Pessoas', exact: true }).click()
  await page.getByRole('button', { name: 'Nova pessoa' }).click()
  await page.getByLabel('Nome', { exact: true }).fill('Gabriela Alves')
  await page.getByLabel('E-mail Google').fill('gabriela.alves@exemplo.com')
  await page.getByRole('checkbox', { name: 'Louvor' }).check()
  await page.getByRole('button', { name: 'Salvar pessoa' }).click()
  await expect(page.getByRole('row').filter({ hasText: 'Gabriela Alves' })).toBeVisible()

  await irPara(page, 'Escalas')
  await agendar(page, 'Louvor', ['Diego Rocha', 'Bruno Lima', 'Gabriela Alves'])
  await agendar(page, 'Recepção', ['Elisa Martins'])
}

const contadores = (page: Page) => page.getByTestId('contadores')

test('painel no formato do esboço, agrupado por ministério, e atualizado sem recarregar a página', async ({ page }) => {
  await prepararCulto(page)
  await irPara(page, 'Painel')
  await expect(page.getByRole('heading', { name: 'Painel', exact: true })).toBeVisible()

  // 16h00: ninguém chegou
  await expect(page.getByTestId('cabecalho-ocorrencia')).toHaveText('Culto de domingo, 18h · 18:00 · Templo principal')
  await expect(contadores(page)).toContainText('Presentes 0 Atrasados 0 Fora do local 0 Sem resposta 0 Aguardando 4')
  await expect(page.getByRole('group', { name: 'Ministério Louvor' })).toBeVisible()
  await expect(page.getByRole('group', { name: 'Ministério Recepção' })).toBeVisible()
  await expect(linha(page, 'Diego Rocha')).toContainText('aguardando')

  // 17h45: Diego faz o check-in no celular dele; o painel aberto acompanha sem recarregar
  await page.clock.fastForward('01:45:00')
  await checkin(page, 'Diego Rocha', TEMPLO)
  await expect(contadores(page)).toContainText('Presentes 1 Atrasados 0 Fora do local 0 Sem resposta 0 Aguardando 3')
  await expect(linha(page, 'Diego Rocha')).toContainText('presente')
  await expect(linha(page, 'Diego Rocha')).toContainText('17:45')

  // 17h50: Bruno tenta de longe
  await page.clock.fastForward('00:05:00')
  await checkin(page, 'Bruno Lima', LONGE)
  await expect(linha(page, 'Bruno Lima')).toContainText('fora do local')
  await expect(linha(page, 'Bruno Lima')).toContainText('17:50')

  // 17h55: Diego encerra antes do fim
  await page.clock.fastForward('00:05:00')
  await page.evaluate(() => window.__demo!.checkout('Diego Rocha'))
  await expect(linha(page, 'Diego Rocha')).toContainText('encerrou antes')

  // 18h20: Gabriela chega com atraso
  await page.clock.fastForward('00:25:00')
  await checkin(page, 'Gabriela Alves', TEMPLO)
  await expect(linha(page, 'Gabriela Alves')).toContainText('atrasado')
  await expect(linha(page, 'Gabriela Alves')).toContainText('18:20')
  await expect(contadores(page)).toContainText('Presentes 1 Atrasados 1 Fora do local 1 Sem resposta 0 Aguardando 1')
  // a cor nunca é o único sinal: cada linha diz o estado em palavras
  await expect(linha(page, 'Elisa Martins')).toContainText('aguardando')

  // 19h05: a janela fechou e Elisa ficou sem resposta
  await page.clock.fastForward('00:45:00')
  await expect(contadores(page)).toContainText('Presentes 1 Atrasados 1 Fora do local 1 Sem resposta 1 Aguardando 0')
  await expect(linha(page, 'Elisa Martins')).toContainText('sem resposta')
})

test('o painel mostra um dia e deixa escolher a ocorrência quando há mais de uma', async ({ page }) => {
  await prepararCulto(page)
  await irPara(page, 'Escalas')
  // segunda ocorrência no mesmo dia, em outro horário
  const form = page.getByRole('form', { name: 'Nova escala' })
  await form.getByRole('combobox', { name: 'Evento', exact: true }).selectOption({ label: 'Culto de domingo, 18h' })
  await form.getByRole('combobox', { name: 'Local', exact: true }).selectOption({ label: 'Sala de ensaio' })
  await form.getByRole('textbox', { name: 'Data', exact: true }).fill('2027-01-10')
  await form.getByRole('textbox', { name: 'Início', exact: true }).fill('20:30')
  await form.getByRole('textbox', { name: 'Fim', exact: true }).fill('21:30')
  await form.getByRole('combobox', { name: 'Ministério', exact: true }).selectOption({ label: 'Louvor' })
  await form.getByRole('checkbox', { name: 'Diego Rocha', exact: true }).check()
  await form.getByRole('button', { name: 'Criar escala' }).click()
  await expect(page.getByRole('status')).toContainText('Escala criada')

  await irPara(page, 'Painel')
  const escolha = page.getByRole('combobox', { name: 'Ocorrência' })
  await expect(escolha.locator('option')).toHaveText([
    'Culto de domingo, 18h · 18:00 · Templo principal',
    'Culto de domingo, 18h · 20:30 · Sala de ensaio',
  ])
  await escolha.selectOption({ index: 1 })
  await expect(page.getByTestId('cabecalho-ocorrencia')).toHaveText('Culto de domingo, 18h · 20:30 · Sala de ensaio')
  await expect(page.getByTestId('pessoa-linha')).toHaveCount(1)

  // outro dia: nada marcado
  await page.getByLabel('Data', { exact: true }).fill('2027-01-11')
  await expect(page.getByText('Nenhuma escala neste dia.')).toBeVisible()
})

test('líder vê "ver no mapa" de quem está fora do local e o mapa mostra a distância; não vê outro ministério', async ({ page }) => {
  await prepararCulto(page)
  await page.clock.fastForward('01:50:00')
  await checkin(page, 'Bruno Lima', LONGE)
  await perfil(page, 'lider')
  await irPara(page, 'Painel')

  await expect(page.getByRole('group', { name: 'Ministério Louvor' })).toBeVisible()
  await expect(page.getByRole('group', { name: 'Ministério Recepção' })).toHaveCount(0)
  await expect(page.getByText('Elisa Martins')).toHaveCount(0)
  await expect(contadores(page)).toContainText('Aguardando 2')

  await expect(linha(page, 'Bruno Lima')).toContainText('fora do local')
  // quem está aguardando não tem mapa
  await expect(linha(page, 'Diego Rocha').getByRole('button', { name: /ver no mapa/i })).toHaveCount(0)
  await linha(page, 'Bruno Lima').getByRole('button', { name: /ver no mapa/i }).click()
  const mapa = page.getByRole('dialog', { name: /Mapa de Bruno Lima/ })
  await expect(mapa).toBeVisible()
  await expect(mapa).toContainText(/a \d[\d.]* m do local/)
  await expect(mapa.locator('.leaflet-container')).toBeVisible()
  // nenhuma coordenada vai para o endereço da página
  expect(page.url()).not.toMatch(/-26\.|lat|lng/)
  await mapa.getByRole('button', { name: 'Fechar mapa' }).click()
  await expect(mapa).toHaveCount(0)
})

test('consulta vê toda a igreja, mas nunca o link do mapa nem coordenadas', async ({ page }) => {
  await prepararCulto(page)
  await page.clock.fastForward('01:50:00')
  await checkin(page, 'Bruno Lima', LONGE)
  await perfil(page, 'consulta')
  await irPara(page, 'Painel')

  await expect(page.getByRole('group', { name: 'Ministério Louvor' })).toBeVisible()
  await expect(page.getByRole('group', { name: 'Ministério Recepção' })).toBeVisible()
  await expect(linha(page, 'Bruno Lima')).toContainText('fora do local')
  await expect(page.getByRole('button', { name: /ver no mapa/i })).toHaveCount(0)
  await expect(page.getByRole('link', { name: /ver no mapa/i })).toHaveCount(0)
  const html = await page.locator('main').innerHTML()
  expect(html).not.toMatch(/-26\.|-48\.|"lat"|"lng"/)
  expect(page.url()).not.toMatch(/-26\.|lat|lng/)
})

test('relatório: período, ministério e pessoa filtram a tabela e o detalhe; líder só vê o próprio ministério', async ({ page }) => {
  await prepararCulto(page)
  await page.clock.fastForward('01:45:00')
  await checkin(page, 'Diego Rocha', TEMPLO)
  await page.clock.fastForward('00:05:00')
  await checkin(page, 'Bruno Lima', LONGE)
  await page.clock.fastForward('00:25:00')
  await checkin(page, 'Gabriela Alves', TEMPLO)
  // 19h05: a janela fechou
  await page.clock.fastForward('00:45:00')

  await irPara(page, 'Relatório')
  await expect(page.getByRole('heading', { name: 'Relatório', exact: true })).toBeVisible()
  // o padrão são os últimos 30 dias, que incluem o culto
  await expect(page.getByLabel('De', { exact: true })).toHaveValue('2026-12-11')
  await expect(page.getByLabel('Até', { exact: true })).toHaveValue('2027-01-10')

  const resumo = page.getByRole('table', { name: 'Presença por pessoa' })
  await expect(resumo.getByRole('columnheader')).toHaveText(['Pessoa', 'Escalas', 'Presentes', 'Atrasados', 'Faltas', 'Presença'])
  await expect(resumo.getByRole('row')).toHaveCount(5) // cabeçalho e quatro pessoas
  await expect(resumo.getByRole('row').filter({ hasText: 'Diego Rocha' })).toContainText('100%')
  await expect(resumo.getByRole('row').filter({ hasText: 'Gabriela Alves' })).toContainText('100%')
  // Bruno ficou fora do local e a janela fechou: falta
  await expect(resumo.getByRole('row').filter({ hasText: 'Bruno Lima' }).getByRole('cell')).toHaveText(['Bruno Lima', '1', '0', '0', '1', '0%'])
  await expect(resumo.getByRole('row').filter({ hasText: 'Elisa Martins' }).getByRole('cell')).toHaveText(['Elisa Martins', '1', '0', '0', '1', '0%'])

  const detalhe = page.getByRole('table', { name: 'Detalhe das escalas' })
  await expect(detalhe.getByRole('row')).toHaveCount(5)
  await expect(detalhe.getByRole('row').filter({ hasText: 'Elisa Martins' })).toContainText('Sem resposta')
  await expect(detalhe.getByRole('row').filter({ hasText: 'Bruno Lima' })).toContainText('Fora do local')

  // ministério
  await page.getByRole('combobox', { name: 'Ministério', exact: true }).selectOption({ label: 'Recepção' })
  await expect(resumo.getByRole('row')).toHaveCount(2)
  await expect(resumo).toContainText('Elisa Martins')
  await expect(detalhe.getByRole('row')).toHaveCount(2)
  await page.getByRole('combobox', { name: 'Ministério', exact: true }).selectOption({ label: 'Todos os ministérios' })

  // pessoa
  await page.getByRole('combobox', { name: 'Pessoa', exact: true }).selectOption({ label: 'Diego Rocha' })
  await expect(resumo.getByRole('row')).toHaveCount(2)
  await expect(detalhe.getByRole('row')).toHaveCount(2)
  await page.getByRole('combobox', { name: 'Pessoa', exact: true }).selectOption({ label: 'Todas as pessoas' })

  // período que não alcança o culto
  await page.getByLabel('Até', { exact: true }).fill('2027-01-09')
  await expect(page.getByText('Nenhuma escala neste período.')).toBeVisible()

  // período maior que 366 dias
  await page.getByLabel('De', { exact: true }).fill('2025-01-01')
  await expect(page.getByRole('alert')).toContainText('no máximo 366 dias')
  await expect(resumo).toHaveCount(0)
  await page.getByLabel('De', { exact: true }).fill('2026-12-11')
  await page.getByLabel('Até', { exact: true }).fill('2027-01-10')
  await expect(resumo).toBeVisible()

  // líder: só o Louvor
  await perfil(page, 'lider')
  await irPara(page, 'Relatório')
  await expect(page.getByRole('combobox', { name: 'Ministério', exact: true }).locator('option')).toHaveText(['Todos os ministérios', 'Louvor'])
  await expect(page.getByRole('table', { name: 'Presença por pessoa' }).getByRole('row')).toHaveCount(4)
  await expect(page.getByText('Elisa Martins')).toHaveCount(0)
})

test('Exportar em Excel baixa um .xlsx com Resumo e Detalhe, sem coordenadas nem e-mails', async ({ page }) => {
  await prepararCulto(page)
  await page.clock.fastForward('01:50:00')
  await checkin(page, 'Bruno Lima', LONGE)
  await checkin(page, 'Diego Rocha', TEMPLO)
  await page.clock.fastForward('01:15:00')

  await irPara(page, 'Relatório')
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar em Excel' }).click()])
  expect(download.suggestedFilename()).toBe('relatorio-presenca-2026-12-11-a-2027-01-10.xlsx')
  const caminho = await download.path()

  const wb = new ExcelJS.Workbook()
  await wb.xlsx.readFile(caminho)
  expect(wb.worksheets.map((w) => w.name)).toEqual(['Resumo', 'Detalhe'])
  const resumo = wb.getWorksheet('Resumo')!
  expect((resumo.getRow(1).values as unknown[]).slice(1)).toEqual(['Pessoa', 'Escalas', 'Presentes', 'Atrasados', 'Faltas', 'Presença (%)'])
  expect(resumo.rowCount).toBe(5)
  const detalhe = wb.getWorksheet('Detalhe')!
  const cabecalho = (detalhe.getRow(1).values as unknown[]).slice(1) as string[]
  expect(cabecalho).toEqual(['Data', 'Início', 'Fim', 'Evento', 'Local', 'Ministério', 'Pessoa', 'Entrada', 'Saída'])
  expect(detalhe.rowCount).toBe(5)

  const tudo: string[] = []
  for (const w of wb.worksheets) w.eachRow((r) => (r.values as unknown[]).forEach((v) => v !== undefined && tudo.push(String(v))))
  const texto = tudo.join('\n').toLowerCase()
  expect(texto).toContain('bruno lima')
  expect(texto).not.toMatch(/lat|lng|latitude|longitude|e-mail|email|@|-26\.|-48\./)
})

test('líder escalado como voluntário em outro ministério não o vê no Painel nem no Relatório, mas vê em Minhas escalas', async ({ page }) => {
  await prepararCulto(page)
  // Bruno (líder do Louvor) também serve na Recepção, escalado pelo administrador
  await irPara(page, 'Configurações')
  await page.getByRole('navigation', { name: 'Configurações' }).getByRole('link', { name: 'Pessoas', exact: true }).click()
  await page.getByRole('row').filter({ hasText: 'Bruno Lima' }).getByRole('button', { name: 'Editar' }).click()
  await page.getByRole('checkbox', { name: 'Recepção' }).check()
  await page.getByRole('button', { name: 'Salvar pessoa' }).click()
  await expect(page.getByRole('row').filter({ hasText: 'Bruno Lima' })).toContainText('Louvor, Recepção')
  await irPara(page, 'Escalas')
  await agendar(page, 'Recepção', ['Bruno Lima'], 'Sala de ensaio')

  await perfil(page, 'lider')
  await irPara(page, 'Painel')
  await expect(page.getByRole('group', { name: 'Ministério Louvor' })).toBeVisible()
  await expect(page.getByRole('group', { name: 'Ministério Recepção' })).toHaveCount(0)
  await expect(page.getByTestId('pessoa-linha')).toHaveCount(3)
  await expect(contadores(page)).toContainText('Aguardando 3')

  await irPara(page, 'Relatório')
  await expect(page.getByRole('combobox', { name: 'Ministério', exact: true }).locator('option')).toHaveText(['Todos os ministérios', 'Louvor'])
  await expect(page.getByRole('table', { name: 'Detalhe das escalas' }).getByRole('row')).toHaveCount(4)
  await expect(page.getByRole('table', { name: 'Detalhe das escalas' })).not.toContainText('Recepção')

  await irPara(page, 'Minhas escalas')
  await expect(page.getByTestId('minha-escala')).toHaveCount(2)
})

test('presente que ainda não saiu mostra "saída pendente"', async ({ page }) => {
  await prepararCulto(page)
  await irPara(page, 'Painel')
  await page.clock.fastForward('01:45:00')
  await checkin(page, 'Diego Rocha', TEMPLO)
  await expect(linha(page, 'Diego Rocha')).toContainText('saída pendente')
  await page.evaluate(() => window.__demo!.checkout('Diego Rocha'))
  await expect(linha(page, 'Diego Rocha')).not.toContainText('saída pendente')
  await expect(linha(page, 'Elisa Martins')).not.toContainText('saída pendente')
})
