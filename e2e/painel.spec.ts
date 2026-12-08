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

test('Quem já chegou no formato do esboço, agrupado por ministério, e atualizado sem recarregar a página', async ({ page }) => {
  await prepararCulto(page)
  await irPara(page, 'Quem já chegou')
  await expect(page.getByRole('heading', { name: 'Quem já chegou', exact: true })).toBeVisible()

  // 16h00: ninguém chegou
  await expect(page.getByTestId('cabecalho-ocorrencia')).toHaveText('Culto de domingo, 18h · 18:00 · Templo principal')
  await expect(contadores(page)).toContainText('Chegaram 0 Chegaram depois do início 0 A caminho 0 Sem confirmação 0 Aguardando 4')
  await expect(page.getByRole('group', { name: 'Ministério Louvor' })).toBeVisible()
  await expect(page.getByRole('group', { name: 'Ministério Recepção' })).toBeVisible()
  await expect(linha(page, 'Diego Rocha')).toContainText('aguardando')

  // 17h45: Diego toca em Cheguei no celular dele; a tela aberta acompanha sem recarregar
  await page.clock.fastForward('01:45:00')
  await checkin(page, 'Diego Rocha', TEMPLO)
  await expect(contadores(page)).toContainText('Chegaram 1 Chegaram depois do início 0 A caminho 0 Sem confirmação 0 Aguardando 3')
  await expect(linha(page, 'Diego Rocha')).toContainText('chegou 17:45')
  await expect(linha(page, 'Diego Rocha')).toHaveClass(/marcador-chegou/)

  // 17h50: Bruno tenta de longe
  await page.clock.fastForward('00:05:00')
  await checkin(page, 'Bruno Lima', LONGE)
  await expect(linha(page, 'Bruno Lima')).toContainText('a caminho')
  await expect(linha(page, 'Bruno Lima')).toContainText('a cerca de 2 km do local')
  await expect(linha(page, 'Bruno Lima')).toHaveClass(/marcador-neutro/)

  // 17h55: Diego sai antes do fim
  await page.clock.fastForward('00:05:00')
  await page.evaluate(() => window.__demo!.checkout('Diego Rocha'))
  await expect(linha(page, 'Diego Rocha')).toContainText('saiu antes do fim 17:55')

  // 18h20: Gabriela chega depois do início
  await page.clock.fastForward('00:25:00')
  await checkin(page, 'Gabriela Alves', TEMPLO)
  await expect(linha(page, 'Gabriela Alves')).toContainText('chegou depois do início 18:20')
  await expect(linha(page, 'Gabriela Alves')).toHaveClass(/marcador-chegou/)
  await expect(contadores(page)).toContainText('Chegaram 1 Chegaram depois do início 1 A caminho 1 Sem confirmação 0 Aguardando 1')
  // a cor nunca é o único sinal: cada linha diz o estado em palavras
  await expect(linha(page, 'Elisa Martins')).toContainText('aguardando')

  // 19h05: a janela fechou e Elisa ficou sem confirmação
  await page.clock.fastForward('00:45:00')
  await expect(contadores(page)).toContainText('Chegaram 1 Chegaram depois do início 1 A caminho 0 Sem confirmação 2 Aguardando 0')
  await expect(linha(page, 'Elisa Martins')).toContainText('sem confirmação')
  await expect(linha(page, 'Elisa Martins')).toHaveClass(/marcador-neutro/)
  // Bruno não voltou a tocar: com a janela fechada, deixa de estar a caminho
  await expect(linha(page, 'Bruno Lima')).toContainText('sem confirmação')
  await expect(linha(page, 'Bruno Lima')).not.toContainText('a cerca de')

  // sem vermelho na tela: nenhuma linha nem contador usa a cor de erro
  const cores = await page.locator('main').evaluate((m) =>
    [...m.querySelectorAll('[data-testid="pessoa-linha"], [data-testid="contadores"] span')].flatMap((el) => {
      const c = getComputedStyle(el)
      return [c.color, c.borderLeftColor, c.backgroundColor]
    }),
  )
  expect(cores).not.toContain('rgb(163, 32, 32)')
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

  await irPara(page, 'Quem já chegou')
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

test('líder vê a distância aproximada de quem está a caminho, sem mapa e sem coordenadas; não vê outro ministério', async ({ page }) => {
  await prepararCulto(page)
  await page.clock.fastForward('01:50:00')
  await checkin(page, 'Bruno Lima', LONGE)
  await perfil(page, 'lider')
  await irPara(page, 'Quem já chegou')

  await expect(page.getByRole('group', { name: 'Ministério Louvor' })).toBeVisible()
  await expect(page.getByRole('group', { name: 'Ministério Recepção' })).toHaveCount(0)
  await expect(page.getByText('Elisa Martins')).toHaveCount(0)
  await expect(contadores(page)).toContainText('Aguardando 2')

  await expect(linha(page, 'Bruno Lima')).toContainText('a caminho')
  await expect(linha(page, 'Bruno Lima')).toContainText('a cerca de 2 km do local')
  // quem está aguardando não mostra distância
  await expect(linha(page, 'Diego Rocha')).not.toContainText('a cerca de')
  // sem link, sem botão, sem janela e sem mapa (fora o cartão de avisos do próprio aparelho)
  await expect(page.locator('main button:not([data-testid="cartao-avisos"] button)')).toHaveCount(0)
  await expect(page.locator('main').getByRole('link')).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('.leaflet-container, .mapa')).toHaveCount(0)
  const html = await page.locator('main').innerHTML()
  expect(html).not.toMatch(/-26\.|-48\.|"lat"|"lng"|latitude|longitude/)
  expect(page.url()).not.toMatch(/-26\.|lat|lng/)
})

test('consulta vê toda a igreja e quem está a caminho, mas nunca a distância, mapa nem coordenadas', async ({ page }) => {
  await prepararCulto(page)
  await page.clock.fastForward('01:50:00')
  await checkin(page, 'Bruno Lima', LONGE)
  await perfil(page, 'consulta')
  await irPara(page, 'Quem já chegou')

  await expect(page.getByRole('group', { name: 'Ministério Louvor' })).toBeVisible()
  await expect(page.getByRole('group', { name: 'Ministério Recepção' })).toBeVisible()
  await expect(linha(page, 'Bruno Lima')).toContainText('a caminho')
  await expect(linha(page, 'Bruno Lima')).not.toContainText('a cerca de')
  await expect(page.locator('main button:not([data-testid="cartao-avisos"] button)')).toHaveCount(0)
  await expect(page.locator('.leaflet-container, .mapa')).toHaveCount(0)
  const html = await page.locator('main').innerHTML()
  expect(html).not.toMatch(/-26\.|-48\.|"lat"|"lng"/)
  expect(page.url()).not.toMatch(/-26\.|lat|lng/)
})

/** Relatórios só do dia do culto: o histórico inventado da demonstração fica fora do período. */
async function soODiaDoCulto(page: Page) {
  await page.getByLabel('De', { exact: true }).fill('2027-01-10')
  await page.getByLabel('Até', { exact: true }).fill('2027-01-10')
}
const relatorio = (page: Page, nome: string) => page.getByRole('group', { name: 'Relatório' }).getByRole('button', { name: nome, exact: true }).click()

test('relatórios: período, ministério e pessoa filtram; percentual por pessoa; líder só vê o próprio ministério', async ({ page }) => {
  await prepararCulto(page)
  await page.clock.fastForward('01:45:00')
  await checkin(page, 'Diego Rocha', TEMPLO)
  await page.clock.fastForward('00:05:00')
  await checkin(page, 'Bruno Lima', LONGE)
  await page.clock.fastForward('00:25:00')
  await checkin(page, 'Gabriela Alves', TEMPLO)
  // 19h05: a janela fechou
  await page.clock.fastForward('00:45:00')

  await irPara(page, 'Relatórios')
  await expect(page.getByRole('heading', { name: 'Relatórios', exact: true })).toBeVisible()
  // o padrão são os últimos 12 meses (este e os 11 anteriores)
  await expect(page.getByLabel('De', { exact: true })).toHaveValue('2026-02-01')
  await expect(page.getByLabel('Até', { exact: true })).toHaveValue('2027-01-10')
  await soODiaDoCulto(page)

  // chegada: no horário, depois do início, longe do local (com a distância aproximada) e sem confirmação
  const chegada = page.getByRole('table', { name: 'Chegada' })
  await expect(chegada.getByRole('row')).toHaveCount(5)
  await expect(chegada.getByRole('row').filter({ hasText: 'Diego Rocha' })).toContainText('No horário')
  await expect(chegada.getByRole('row').filter({ hasText: 'Gabriela Alves' })).toContainText('Depois do início')
  await expect(chegada.getByRole('row').filter({ hasText: 'Bruno Lima' })).toContainText('Longe do local')
  await expect(chegada.getByRole('row').filter({ hasText: 'Bruno Lima' })).toContainText('A cerca de 2 km do local')
  await expect(chegada.getByRole('row').filter({ hasText: 'Elisa Martins' })).toContainText('Sem confirmação')

  await relatorio(page, 'Por pessoa')
  const pessoas = page.getByRole('table', { name: 'Por pessoa' })
  await expect(pessoas.getByRole('columnheader')).toHaveText(['Pessoa', 'Escalas', 'No horário', 'Depois do início', 'Longe do local', 'Sem confirmação', 'A acontecer'])
  await expect(pessoas.getByRole('row')).toHaveCount(5)
  await expect(pessoas.getByRole('row').filter({ hasText: 'Diego Rocha' }).getByRole('cell')).toHaveText(['Diego Rocha', '1', '1 (100%)', '0 (0%)', '0 (0%)', '0 (0%)', '0'])
  await expect(pessoas.getByRole('row').filter({ hasText: 'Bruno Lima' }).getByRole('cell')).toHaveText(['Bruno Lima', '1', '0 (0%)', '0 (0%)', '1 (100%)', '0 (0%)', '0'])

  // ministério e pessoa
  await page.getByRole('combobox', { name: 'Ministério', exact: true }).selectOption({ label: 'Recepção' })
  await expect(pessoas.getByRole('row')).toHaveCount(2)
  await expect(pessoas).toContainText('Elisa Martins')
  await page.getByRole('combobox', { name: 'Ministério', exact: true }).selectOption({ label: 'Todos os ministérios' })
  await page.getByRole('combobox', { name: 'Pessoa', exact: true }).selectOption({ label: 'Diego Rocha' })
  await expect(pessoas.getByRole('row')).toHaveCount(2)
  await page.getByRole('combobox', { name: 'Pessoa', exact: true }).selectOption({ label: 'Todas as pessoas' })

  // unidade: Culto inclui Música (Louvor) e Técnica, não Acolhimento (Recepção)
  await page.getByRole('combobox', { name: 'Unidade', exact: true }).selectOption({ label: 'Campus Centro / Culto' })
  await expect(pessoas.getByRole('row')).toHaveCount(4)
  await expect(pessoas).not.toContainText('Elisa Martins')
  await page.getByRole('button', { name: 'Limpar filtros' }).click()

  // período que não alcança o culto
  await page.getByLabel('De', { exact: true }).fill('2027-01-11')
  await page.getByLabel('Até', { exact: true }).fill('2027-01-11')
  await expect(page.getByText('Nenhuma escala neste período.')).toBeVisible()

  // período maior que 366 dias
  await page.getByLabel('De', { exact: true }).fill('2025-01-01')
  await expect(page.getByRole('alert')).toContainText('no máximo 366 dias')
  await expect(pessoas).toHaveCount(0)

  // líder: só o Louvor, nos filtros e nas tabelas
  await perfil(page, 'lider')
  await irPara(page, 'Relatórios')
  await soODiaDoCulto(page)
  await expect(page.getByRole('combobox', { name: 'Ministério', exact: true }).locator('option')).toHaveText(['Todos os ministérios', 'Louvor'])
  await relatorio(page, 'Por pessoa')
  await expect(page.getByRole('table', { name: 'Por pessoa' }).getByRole('row')).toHaveCount(4)
  await expect(page.getByText('Elisa Martins')).toHaveCount(0)
})

test('relatórios em Excel: uma aba por relatório escolhido, sem coordenadas nem e-mails', async ({ page }) => {
  await prepararCulto(page)
  await page.clock.fastForward('01:50:00')
  await checkin(page, 'Bruno Lima', LONGE)
  await checkin(page, 'Diego Rocha', TEMPLO)
  await page.clock.fastForward('01:15:00')

  await irPara(page, 'Relatórios')
  await soODiaDoCulto(page)
  await expect(page.getByRole('table', { name: 'Chegada' })).toBeVisible()
  const grupo = page.getByRole('group', { name: 'Relatórios nos arquivos' })
  for (const nome of ['Volume', 'Por tipo de evento', 'Por tipo de escala', 'Por ministério', 'Por função', 'Por local']) await grupo.getByRole('checkbox', { name: nome, exact: true }).uncheck()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Baixar Excel' }).click()])
  expect(download.suggestedFilename()).toBe('painel-transforme-2027-01-10-a-2027-01-10.xlsx')

  const wb = new ExcelJS.Workbook()
  await wb.xlsx.readFile(await download.path())
  expect(wb.worksheets.map((w) => w.name)).toEqual(['Indicadores', 'Chegada', 'Por pessoa'])
  const pessoa = wb.getWorksheet('Por pessoa')!
  expect(pessoa.rowCount).toBe(5)
  const tudo: string[] = []
  for (const w of wb.worksheets) w.eachRow((r) => (r.values as unknown[]).forEach((v) => v !== undefined && v !== null && tudo.push(String(v))))
  const texto = tudo.join('\n').toLowerCase()
  expect(texto).toContain('bruno lima')
  // a distância aproximada aparece porque a regra deixa o administrador ver; coordenadas e e-mails nunca
  expect(texto).toContain('a cerca de 2 km do local')
  expect(texto).not.toMatch(/latitude|longitude|e-mail|email|@|-26\.|-48\./)
  expect(texto).not.toMatch(/check-?in|check-?out|atrasad|falta|fora do local|sem resposta/)
})

test('líder escalado como voluntário em outro ministério não o vê em Quem já chegou nem em Relatórios, mas vê em Minhas escalas', async ({ page }) => {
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
  await irPara(page, 'Quem já chegou')
  await expect(page.getByRole('group', { name: 'Ministério Louvor' })).toBeVisible()
  await expect(page.getByRole('group', { name: 'Ministério Recepção' })).toHaveCount(0)
  await expect(page.getByTestId('pessoa-linha')).toHaveCount(3)
  await expect(contadores(page)).toContainText('Aguardando 3')

  // 18h05: as escalas começaram e entram no relatório de chegada
  await page.clock.fastForward('02:05:00')
  await irPara(page, 'Relatórios')
  await soODiaDoCulto(page)
  await expect(page.getByRole('combobox', { name: 'Ministério', exact: true }).locator('option')).toHaveText(['Todos os ministérios', 'Louvor'])
  await expect(page.getByRole('table', { name: 'Chegada' }).getByRole('row')).toHaveCount(4)
  await expect(page.getByRole('table', { name: 'Chegada' })).not.toContainText('Recepção')

  await irPara(page, 'Minhas escalas')
  await expect(page.getByTestId('minha-escala')).toHaveCount(2)
})

test('quem chegou e ainda não saiu mostra "ainda no local"', async ({ page }) => {
  await prepararCulto(page)
  await irPara(page, 'Quem já chegou')
  await page.clock.fastForward('01:45:00')
  await checkin(page, 'Diego Rocha', TEMPLO)
  await expect(linha(page, 'Diego Rocha')).toContainText('ainda no local')
  await page.evaluate(() => window.__demo!.checkout('Diego Rocha'))
  await expect(linha(page, 'Diego Rocha')).not.toContainText('ainda no local')
  await expect(linha(page, 'Diego Rocha')).toContainText('saiu antes do fim')
  await expect(linha(page, 'Elisa Martins')).not.toContainText('ainda no local')
})
