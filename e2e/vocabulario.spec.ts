import { test, expect, type Page } from '@playwright/test'

// Vocabulário de chegada (decisão de 06/12/2026): nada do que a pessoa lê, abaixo do cabeçalho, fala em
// check-in, check-out, atraso, falta, "fora do local" ou "sem resposta". O nome do produto no cabeçalho
// ("Check-in de Escalas") é a única exceção, por isso a conferência olha só o conteúdo de <main>.
// Relógio: domingo, 10/01/2027, 16h00 em São Paulo. Culto das 18h às 20h.
const INICIO_TESTE = new Date('2027-01-10T19:00:00Z')
const TEMPLO = { latitude: -26.2433, longitude: -48.6384, accuracy: 10 }
const LONGE = { latitude: -26.2613, longitude: -48.6384, accuracy: 10 }
const PALAVRAS_ANTIGAS = /check-?in|check-?out|atrasad|falta|fora do local|sem resposta/i

const menu = (page: Page) => page.getByRole('navigation', { name: 'Menu principal' })
const irPara = (page: Page, rotulo: string) => menu(page).getByRole('link', { name: rotulo, exact: true }).click()
const perfil = (page: Page, p: string) => page.getByLabel('Perfil de demonstração').selectOption(p)

declare global {
  interface Window {
    __demo?: {
      checkin(nome: string, lat: number, lng: number): Promise<void>
      checkout(nome: string): Promise<void>
    }
  }
}

/** Texto visível do conteúdo da página, abaixo do cabeçalho e do menu. */
async function textoVisivel(page: Page): Promise<string> {
  return page.locator('main').evaluate((m) => (m as HTMLElement).innerText)
}

async function semPalavrasAntigas(page: Page, onde: string) {
  const texto = await textoVisivel(page)
  expect(texto.length, `${onde}: a página tem conteúdo`).toBeGreaterThan(20)
  expect(texto.match(PALAVRAS_ANTIGAS)?.[0] ?? null, `${onde}: ${texto}`).toBeNull()
}

async function agendar(page: Page, ministerio: string, pessoas: string[], localNome: string) {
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

test('a tela do voluntário não usa as palavras antigas em nenhum momento da escala', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation(LONGE)
  await page.clock.install({ time: INICIO_TESTE })
  await page.goto('/?demo=1')
  await irPara(page, 'Escalas')
  await agendar(page, 'Louvor', ['Diego Rocha'], 'Templo principal')
  await agendar(page, 'Louvor', ['Diego Rocha'], 'Sala de ensaio')
  await perfil(page, 'voluntario')
  await expect(page.getByRole('heading', { name: 'Início', exact: true })).toBeVisible()

  // antes do aceite: o termo e o aviso de que falta aceitar
  await semPalavrasAntigas(page, 'Início, termo ainda não aceito')
  await page.getByRole('button', { name: 'Aceitar o termo' }).click()
  await semPalavrasAntigas(page, 'Início, antes da janela')

  const templo = page.getByTestId('minha-escala').filter({ hasText: 'Templo principal' })
  // 17h40: de longe
  await page.clock.fastForward('01:40:00')
  await templo.getByRole('button', { name: 'Cheguei' }).click()
  await expect(templo).toContainText('Parece que você ainda não está no local')
  await semPalavrasAntigas(page, 'Início, ainda não está no local')

  // 18h20: chegou depois do início
  await context.setGeolocation(TEMPLO)
  await page.clock.fastForward('00:40:00')
  await templo.getByRole('button', { name: 'Cheguei' }).click()
  await expect(templo).toContainText('Chegada confirmada às 18:20, depois do início')
  await semPalavrasAntigas(page, 'Início, chegada depois do início')

  await templo.getByRole('button', { name: 'Estou saindo' }).click()
  await expect(templo).toContainText('Saída confirmada às 18:20')
  // 19h10: a sala de ensaio ficou sem confirmação
  await page.clock.fastForward('00:50:00')
  await expect(page.getByTestId('minha-escala').filter({ hasText: 'Sala de ensaio' })).toContainText('Sem confirmação de chegada')
  await semPalavrasAntigas(page, 'Início, depois da janela')

  // 20h30: histórico e perfil
  await page.clock.fastForward('01:20:00')
  await irPara(page, 'Histórico')
  await expect(page.getByTestId('historico-item')).toHaveCount(2)
  await semPalavrasAntigas(page, 'Histórico')
  await irPara(page, 'Perfil')
  await page.getByText('Ler o termo').click()
  await semPalavrasAntigas(page, 'Perfil com o termo aberto')
})

test('Quem já chegou, Painel e Relatórios não usam as palavras antigas', async ({ page }) => {
  await page.clock.install({ time: INICIO_TESTE })
  await page.goto('/?demo=1&e2e=1')
  await irPara(page, 'Escalas')
  await agendar(page, 'Louvor', ['Diego Rocha', 'Bruno Lima'], 'Templo principal')
  await agendar(page, 'Recepção', ['Elisa Martins'], 'Templo principal')

  // 17h45: Diego chega; 17h50: Bruno toca de longe; 18h20: ninguém mais
  await page.clock.fastForward('01:45:00')
  await page.evaluate(() => window.__demo!.checkin('Diego Rocha', -26.2433, -48.6384))
  await page.clock.fastForward('00:05:00')
  await page.evaluate(() => window.__demo!.checkin('Bruno Lima', -26.2613, -48.6384))

  for (const p of ['admin', 'lider', 'consulta']) {
    await perfil(page, p)
    await irPara(page, 'Quem já chegou')
    await expect(page.getByTestId('pessoa-linha').first()).toBeVisible()
    await semPalavrasAntigas(page, `Quem já chegou (${p}), janela aberta`)
  }

  // 19h05: a janela fechou; Elisa e Bruno ficam sem confirmação
  await page.clock.fastForward('01:15:00')
  for (const p of ['admin', 'lider', 'consulta']) {
    await perfil(page, p)
    await irPara(page, 'Quem já chegou')
    await expect(page.getByTestId('contadores')).toContainText('Sem confirmação')
    await semPalavrasAntigas(page, `Quem já chegou (${p}), janela fechada`)
    await irPara(page, 'Painel')
    await expect(page.getByTestId('indicadores')).toBeVisible()
    await semPalavrasAntigas(page, `Painel (${p})`)
    await irPara(page, 'Relatórios')
    await expect(page.getByRole('table', { name: 'Chegada' })).toBeVisible()
    for (const r of ['Volume', 'Por tipo de evento', 'Por tipo de escala', 'Por ministério', 'Por função', 'Por local', 'Por pessoa']) {
      await page.getByRole('group', { name: 'Relatório' }).getByRole('button', { name: r, exact: true }).click()
      await semPalavrasAntigas(page, `Relatórios, ${r} (${p})`)
    }
  }

  // a área do administrador também
  await perfil(page, 'admin')
  await irPara(page, 'Configurações')
  await page.getByRole('navigation', { name: 'Configurações' }).getByRole('link', { name: 'Regras de chegada', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Regras de chegada' })).toBeVisible()
  await semPalavrasAntigas(page, 'Regras de chegada')
})
