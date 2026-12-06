import { test, expect, type Page } from '@playwright/test'

// Relógio controlado: domingo, 10/01/2027, 16h00 em São Paulo (19h00 UTC). Escalas das 18h às 20h:
// janela abre 17h30, tolerância até 18h15, fecha 19h00.
const INICIO_TESTE = new Date('2027-01-10T19:00:00Z')
const TEMPLO = { latitude: -26.2433, longitude: -48.6384, accuracy: 10 }
// cerca de 2 km ao sul do templo
const LONGE = { latitude: -26.2613, longitude: -48.6384, accuracy: 10 }

const menu = (page: Page) => page.getByRole('navigation', { name: 'Menu principal' })

async function criarEscala(page: Page, local: string, pessoa = 'Diego Rocha') {
  const form = page.getByRole('form', { name: 'Nova escala' })
  const lista = (nome: string) => form.getByRole('combobox', { name: nome, exact: true })
  const existe = (await lista('Evento').locator('option').allTextContents()).includes('Culto de domingo, 18h')
  if (existe) await lista('Evento').selectOption({ label: 'Culto de domingo, 18h' })
  else {
    await lista('Evento').selectOption({ label: 'Novo evento' })
    await form.getByRole('textbox', { name: 'Nome do novo evento' }).fill('Culto de domingo, 18h')
  }
  await lista('Local').selectOption({ label: local })
  await form.getByRole('textbox', { name: 'Data', exact: true }).fill('2027-01-10')
  await form.getByRole('textbox', { name: 'Início', exact: true }).fill('18:00')
  await form.getByRole('textbox', { name: 'Fim', exact: true }).fill('20:00')
  await lista('Ministério').selectOption({ label: 'Louvor' })
  await form.getByRole('checkbox', { name: pessoa, exact: true }).check()
  await form.getByRole('button', { name: 'Criar escala' }).click()
  await expect(page.getByRole('status')).toContainText('Escala criada com 1 item')
}

/** O administrador escala Diego no templo (e, se pedido, na sala de ensaio) e a página passa para o voluntário. */
async function prepararVoluntario(page: Page, opcoes: { aceitar?: boolean; salaDeEnsaio?: boolean } = {}) {
  await page.clock.install({ time: INICIO_TESTE })
  await page.goto('/?demo=1')
  await menu(page).getByRole('link', { name: 'Escalas', exact: true }).click()
  await criarEscala(page, 'Templo principal')
  if (opcoes.salaDeEnsaio) await criarEscala(page, 'Sala de ensaio')
  await page.getByLabel('Perfil de demonstração').selectOption('voluntario')
  await expect(page.getByRole('heading', { name: 'Início', exact: true })).toBeVisible()
  if (opcoes.aceitar ?? true) await page.getByRole('button', { name: 'Aceitar o termo' }).click()
}

const cartao = (page: Page, local: string) => page.getByTestId('minha-escala').filter({ hasText: local })

test('o botão Cheguei só aparece dentro da janela; no raio confirma a chegada; Estou saindo grava encerrada_antes', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation(TEMPLO)
  await prepararVoluntario(page, { salaDeEnsaio: true })

  const templo = cartao(page, 'Templo principal')
  await expect(templo).toContainText('Culto de domingo, 18h')
  await expect(templo).toContainText('18:00 às 20:00')
  await expect(templo).toContainText('Você poderá avisar sua chegada a partir das 17:30.')
  await expect(templo.getByRole('button', { name: 'Cheguei' })).toHaveCount(0)

  // 17h45: janela aberta
  await page.clock.fastForward('01:45:00')
  await expect(templo.getByRole('button', { name: 'Cheguei' })).toBeEnabled()
  await templo.getByRole('button', { name: 'Cheguei' }).click()
  await expect(templo).toContainText('Chegada confirmada às 17:45. Sua equipe já sabe que você está aqui.')
  await expect(templo.getByRole('button', { name: 'Cheguei' })).toHaveCount(0)

  // sair antes do fim
  await templo.getByRole('button', { name: 'Estou saindo' }).click()
  await expect(templo).toContainText('Saída confirmada às 17:45')
  await expect(templo.getByRole('button', { name: 'Estou saindo' })).toHaveCount(0)

  // 19h10: a janela fechou e a sala de ensaio ficou sem confirmação
  await page.clock.fastForward('01:25:00')
  await expect(cartao(page, 'Sala de ensaio')).toContainText('Sem confirmação de chegada')
  await expect(cartao(page, 'Sala de ensaio').getByRole('button', { name: 'Cheguei' })).toHaveCount(0)

  // 20h30: as duas escalas terminaram e estão no histórico, sem coordenadas
  await page.clock.fastForward('01:20:00')
  await menu(page).getByRole('link', { name: 'Histórico' }).click()
  await expect(page.getByRole('heading', { name: 'Histórico', exact: true })).toBeVisible()
  const historico = page.getByTestId('historico-item')
  await expect(historico).toHaveCount(2)
  await expect(historico.filter({ hasText: 'Templo principal' })).toContainText('Chegada confirmada, 17:45')
  await expect(historico.filter({ hasText: 'Templo principal' })).toContainText('Saída confirmada, 17:45')
  await expect(historico.filter({ hasText: 'Sala de ensaio' })).toContainText('Sem confirmação de chegada')
  await expect(page.locator('main')).not.toContainText('-26.')
})

test('longe do local mostra que a pessoa ainda não chegou, sem tom de erro, e deixa tocar de novo ao chegar', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation(LONGE)
  await prepararVoluntario(page)
  await page.clock.fastForward('01:40:00')

  const templo = cartao(page, 'Templo principal')
  await templo.getByRole('button', { name: 'Cheguei' }).click()
  const aviso = templo.getByText('Parece que você ainda não está no local. Toque em Cheguei quando chegar.')
  await expect(aviso).toBeVisible()
  await expect(aviso).not.toHaveClass(/erro/)
  await expect(aviso).not.toHaveAttribute('role', 'alert')
  await expect(templo.getByRole('button', { name: 'Cheguei' })).toBeEnabled()

  await context.setGeolocation(TEMPLO)
  await page.clock.fastForward('00:10:00')
  await templo.getByRole('button', { name: 'Cheguei' }).click()
  await expect(templo).toContainText('Chegada confirmada às 17:50')
  await expect(templo).not.toContainText('ainda não está no local')
})

test('chegando depois da tolerância, a chegada é confirmada depois do início', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation(TEMPLO)
  await prepararVoluntario(page)
  // 18h20
  await page.clock.fastForward('02:20:00')
  const templo = cartao(page, 'Templo principal')
  await templo.getByRole('button', { name: 'Cheguei' }).click()
  await expect(templo).toContainText('Chegada confirmada às 18:20, depois do início. Sua equipe já sabe que você está aqui.')
})

test('permissão de localização negada mostra como liberar no Android e no iPhone', async ({ page, context }) => {
  await context.clearPermissions()
  await prepararVoluntario(page)
  await page.clock.fastForward('01:45:00')

  const templo = cartao(page, 'Templo principal')
  await templo.getByRole('button', { name: 'Cheguei' }).click()
  const instrucoes = templo.getByRole('alert')
  await expect(instrucoes).toContainText('A localização está bloqueada para este site')
  await expect(instrucoes).toContainText('Android (Chrome)')
  await expect(instrucoes).toContainText('iPhone (Safari)')
  await expect(templo).not.toContainText('Chegada confirmada')
})

test('revogar o consentimento em Perfil bloqueia um novo aviso de chegada', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation(TEMPLO)
  await prepararVoluntario(page)
  await page.clock.fastForward('01:45:00')
  await expect(cartao(page, 'Templo principal').getByRole('button', { name: 'Cheguei' })).toBeEnabled()

  await menu(page).getByRole('link', { name: 'Perfil' }).click()
  await expect(page.getByText('Versão do termo aceita: 2026-12-v1')).toBeVisible()
  await page.getByRole('button', { name: 'Revogar consentimento' }).click()
  await page.getByRole('button', { name: 'Confirmar revogação' }).click()
  await expect(page.getByText('Aceite o termo para avisar sua chegada.')).toBeVisible()

  await menu(page).getByRole('link', { name: 'Início' }).click()
  await expect(cartao(page, 'Templo principal').getByRole('button', { name: 'Cheguei' })).toBeDisabled()
  await expect(page.getByText('Aceite o termo para avisar sua chegada', { exact: true })).toBeVisible()
})

/** Conta as leituras de localização da página (instalado antes de qualquer script do app). */
async function contarLeituras(page: Page) {
  await page.addInitScript(() => {
    const geo = navigator.geolocation
    const w = window as unknown as { __leituras: { atual: number; observar: number } }
    w.__leituras = { atual: 0, observar: 0 }
    const atual = geo.getCurrentPosition.bind(geo)
    const observar = geo.watchPosition.bind(geo)
    geo.getCurrentPosition = (...a: Parameters<Geolocation['getCurrentPosition']>) => {
      w.__leituras.atual++
      return atual(...a)
    }
    geo.watchPosition = (...a: Parameters<Geolocation['watchPosition']>) => {
      w.__leituras.observar++
      return observar(...a)
    }
  })
  return () => page.evaluate(() => (window as unknown as { __leituras: { atual: number; observar: number } }).__leituras)
}

test('o link do aviso leva ao item e destaca o botão, sem ler a localização sozinho', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation(TEMPLO)
  const leituras = await contarLeituras(page)
  await prepararVoluntario(page)
  await page.clock.fastForward('01:45:00')
  expect(await leituras()).toEqual({ atual: 0, observar: 0 })

  const templo = cartao(page, 'Templo principal')
  const id = await templo.getAttribute('data-item-id')
  // o aviso abre a página com ?item=<id>&acao=entrada (navegação dentro do app, sem recarregar a demonstração)
  await page.evaluate((itemId) => {
    window.history.pushState({}, '', `/?item=${itemId}&acao=entrada`)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }, id)
  const botao = templo.getByRole('button', { name: 'Cheguei' })
  await expect(botao).toHaveAttribute('data-destaque', 'true')
  await expect(botao).toBeFocused()
  // nada foi lido nem registrado sem o toque, nem depois de a tela reavaliar a janela
  await page.clock.fastForward('00:00:30')
  expect(await leituras()).toEqual({ atual: 0, observar: 0 })
  await expect(templo).not.toContainText('Chegada confirmada')

  await botao.click()
  await expect(templo).toContainText('Chegada confirmada às 17:45')
  expect(await leituras()).toEqual({ atual: 1, observar: 0 })

  // Estou saindo não lê a localização
  await templo.getByRole('button', { name: 'Estou saindo' }).click()
  await expect(templo).toContainText('Saída confirmada')
  expect(await leituras()).toEqual({ atual: 1, observar: 0 })

  // a tela do administrador não lê a localização, não tem mapa e não mostra coordenadas
  await page.getByLabel('Perfil de demonstração').selectOption('admin')
  await menu(page).getByRole('link', { name: 'Quem já chegou', exact: true }).click()
  await expect(page.getByTestId('pessoa-linha').filter({ hasText: 'Diego Rocha' })).toContainText('chegou 17:45')
  await expect(page.locator('.leaflet-container, .mapa')).toHaveCount(0)
  expect(await page.locator('main').innerHTML()).not.toMatch(/-26\.|-48\.|"lat"|"lng"|latitude|longitude/)
  expect(await leituras()).toEqual({ atual: 1, observar: 0 })
})

test('depois de revogar o consentimento, Estou saindo continua funcionando e um novo aviso de chegada fica indisponível', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation(TEMPLO)
  await prepararVoluntario(page, { salaDeEnsaio: true })
  await page.clock.fastForward('01:45:00')
  const templo = cartao(page, 'Templo principal')
  await templo.getByRole('button', { name: 'Cheguei' }).click()
  await expect(templo).toContainText('Chegada confirmada às 17:45')

  await menu(page).getByRole('link', { name: 'Perfil' }).click()
  await page.getByRole('button', { name: 'Revogar consentimento' }).click()
  await page.getByRole('button', { name: 'Confirmar revogação' }).click()
  await expect(page.getByText('Aceite o termo para avisar sua chegada.')).toBeVisible()
  await menu(page).getByRole('link', { name: 'Início' }).click()

  await expect(cartao(page, 'Sala de ensaio').getByRole('button', { name: 'Cheguei' })).toBeDisabled()
  await expect(templo.getByRole('button', { name: 'Estou saindo' })).toBeEnabled()
  await templo.getByRole('button', { name: 'Estou saindo' }).click()
  await expect(templo).toContainText('Saída confirmada às 17:45')
})

test('quem tem perfil de gestão avisa a chegada em Minhas escalas, inclusive pelo link do aviso', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation(TEMPLO)
  await page.clock.install({ time: INICIO_TESTE })
  await page.goto('/?demo=1')
  await menu(page).getByRole('link', { name: 'Escalas', exact: true }).click()
  await criarEscala(page, 'Templo principal', 'Bruno Lima')
  await page.getByLabel('Perfil de demonstração').selectOption('lider')
  await page.clock.fastForward('01:45:00')

  // o aviso abre "/" com o item; para o líder isso cai em Minhas escalas com a mesma busca
  await page.evaluate(() => {
    window.history.pushState({}, '', '/?item=qualquer&acao=entrada')
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  await expect(page).toHaveURL(/\/minhas-escalas\?item=qualquer&acao=entrada$/)
  await expect(page.getByRole('heading', { name: 'Minhas escalas' })).toBeVisible()
  await page.getByRole('button', { name: 'Aceitar o termo' }).click()
  const templo = cartao(page, 'Templo principal')
  await templo.getByRole('button', { name: 'Cheguei' }).click()
  await expect(templo).toContainText('Chegada confirmada às 17:45')
})

test('sem escalas próximas, a tela diz isso', async ({ page }) => {
  await page.goto('/?demo=1')
  await page.getByLabel('Perfil de demonstração').selectOption('voluntario')
  await expect(page.getByText('Você não tem escalas próximas')).toBeVisible()
})
