import { test, expect, type Page } from '@playwright/test'

const FUSO = 'America/Sao_Paulo'

/** Data e hora de parede em São Paulo, `minutos` a partir de agora. */
function emSaoPaulo(minutos: number): { data: string; hora: string } {
  const d = new Date(Date.now() + minutos * 60_000)
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]))
  return { data: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}` }
}

/** Uma data bem à frente, para os testes não dependerem do dia em que rodam. */
const daquiA10Dias = () => emSaoPaulo(10 * 24 * 60).data

async function abrirEscalas(page: Page, perfil: string) {
  await page.goto('/?demo=1')
  if (perfil !== 'admin') await page.getByLabel('Perfil de demonstração').selectOption(perfil)
  await page.getByRole('navigation', { name: 'Menu principal' }).getByRole('link', { name: 'Escalas', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Escalas', exact: true })).toBeVisible()
}

async function trocarPerfil(page: Page, perfil: string) {
  await page.getByLabel('Perfil de demonstração').selectOption(perfil)
  await page.getByRole('navigation', { name: 'Menu principal' }).getByRole('link', { name: 'Escalas', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Escalas', exact: true })).toBeVisible()
}

type Dados = { evento?: string; local?: string; data: string; inicio: string; fim: string; diaSeguinte?: boolean; ministerio?: string; pessoas: string[]; semanas?: number }

async function preencher(page: Page, d: Dados) {
  const form = page.getByRole('form', { name: 'Nova escala' })
  const lista = (nome: string) => form.getByRole('combobox', { name: nome, exact: true })
  if (d.evento) {
    const existe = (await lista('Evento').locator('option').allTextContents()).includes(d.evento)
    if (existe) await lista('Evento').selectOption({ label: d.evento })
    else {
      await lista('Evento').selectOption({ label: 'Novo evento' })
      await form.getByRole('textbox', { name: 'Nome do novo evento' }).fill(d.evento)
    }
  }
  if (d.local) await lista('Local').selectOption({ label: d.local })
  await form.getByRole('textbox', { name: 'Data', exact: true }).fill(d.data)
  await form.getByRole('textbox', { name: 'Início', exact: true }).fill(d.inicio)
  await form.getByRole('textbox', { name: 'Fim', exact: true }).fill(d.fim)
  await form.getByRole('checkbox', { name: 'Termina no dia seguinte' }).setChecked(d.diaSeguinte ?? false)
  if (d.ministerio) await lista('Ministério').selectOption({ label: d.ministerio })
  for (const p of d.pessoas) await form.getByRole('checkbox', { name: p, exact: true }).check()
  await form.getByRole('spinbutton', { name: /Repetir toda semana/ }).fill(String(d.semanas ?? 1))
  return form
}

async function criar(page: Page, d: Dados) {
  const form = await preencher(page, d)
  await form.getByRole('button', { name: 'Criar escala' }).click()
}

const ocorrencias = (page: Page) => page.getByTestId('ocorrencia')

test('líder cria o evento, escala pessoas do próprio ministério e repete por 4 semanas', async ({ page }) => {
  await abrirEscalas(page, 'lider')
  const form = page.getByRole('form', { name: 'Nova escala' })
  // só o ministério que lidera
  await expect(form.getByRole('combobox', { name: 'Ministério', exact: true }).locator('option')).toHaveText(['Louvor'])
  // só as pessoas desse ministério
  await expect(form.getByRole('checkbox', { name: 'Diego Rocha' })).toBeVisible()
  await expect(form.getByRole('checkbox', { name: 'Elisa Martins' })).toHaveCount(0)

  await criar(page, { evento: 'Culto de domingo, 19h', local: 'Templo principal', data: daquiA10Dias(), inicio: '19:00', fim: '21:00', pessoas: ['Diego Rocha'], semanas: 4 })
  await expect(page.getByRole('status')).toContainText('Escala criada com 4 item')
  await expect(ocorrencias(page)).toHaveCount(4)
  for (const o of await ocorrencias(page).all()) {
    await expect(o).toContainText('Culto de domingo, 19h')
    await expect(o).toContainText('Templo principal')
    await expect(o).toContainText('19:00 às 21:00')
    await expect(o).toContainText('Louvor')
    await expect(o).toContainText('Diego Rocha')
  }
})

test('o administrador escolhe qualquer ministério', async ({ page }) => {
  await abrirEscalas(page, 'admin')
  const form = page.getByRole('form', { name: 'Nova escala' })
  await expect(form.getByRole('combobox', { name: 'Ministério', exact: true }).locator('option')).toHaveText(['Louvor', 'Mídia', 'Recepção'])
  await form.getByRole('combobox', { name: 'Ministério', exact: true }).selectOption({ label: 'Recepção' })
  await expect(form.getByRole('checkbox', { name: 'Elisa Martins' })).toBeVisible()
  await expect(form.getByRole('checkbox', { name: 'Diego Rocha' })).toHaveCount(0)
})

test('a mesma pessoa pode ter dois itens no mesmo dia em locais diferentes', async ({ page }) => {
  await abrirEscalas(page, 'lider')
  const data = daquiA10Dias()
  await criar(page, { evento: 'Culto de domingo, 19h', local: 'Templo principal', data, inicio: '19:00', fim: '21:00', pessoas: ['Diego Rocha'] })
  await expect(ocorrencias(page)).toHaveCount(1)
  await criar(page, { local: 'Sala de ensaio', data, inicio: '19:00', fim: '21:00', pessoas: ['Diego Rocha'] })
  await expect(ocorrencias(page)).toHaveCount(2)
  await expect(ocorrencias(page).filter({ hasText: 'Templo principal' })).toContainText('Diego Rocha')
  await expect(ocorrencias(page).filter({ hasText: 'Sala de ensaio' })).toContainText('Diego Rocha')
})

test('escalar de novo a mesma pessoa no mesmo evento, local e horário não duplica', async ({ page }) => {
  await abrirEscalas(page, 'lider')
  const dados = { evento: 'Culto de domingo, 19h', local: 'Templo principal', data: daquiA10Dias(), inicio: '19:00', fim: '21:00', pessoas: ['Diego Rocha'] }
  await criar(page, dados)
  await expect(ocorrencias(page)).toHaveCount(1)
  await criar(page, dados)
  await expect(page.getByRole('status')).toContainText('1 já escalado')
  await expect(ocorrencias(page)).toHaveCount(1)
  await expect(ocorrencias(page).getByText('Diego Rocha', { exact: true })).toHaveCount(1)
})

test('fim antes do início é recusado, a não ser que termine no dia seguinte', async ({ page }) => {
  await abrirEscalas(page, 'lider')
  const dados = { evento: 'Vigília', local: 'Templo principal', data: daquiA10Dias(), inicio: '22:00', fim: '01:00', pessoas: ['Diego Rocha'] }
  await criar(page, dados)
  await expect(page.getByRole('alert').filter({ hasText: 'O fim precisa ser depois do início' })).toBeVisible()
  await expect(ocorrencias(page)).toHaveCount(0)

  await criar(page, { ...dados, diaSeguinte: true })
  await expect(ocorrencias(page)).toHaveCount(1)
  await expect(ocorrencias(page)).toContainText('22:00 às 01:00 (dia seguinte)')
})

test('sem pessoas e com semanas fora de 1 a 12 a escala é recusada', async ({ page }) => {
  await abrirEscalas(page, 'lider')
  await criar(page, { evento: 'Culto', local: 'Templo principal', data: daquiA10Dias(), inicio: '19:00', fim: '21:00', pessoas: [], semanas: 13 })
  const alerta = page.getByRole('alert')
  await expect(alerta).toContainText('Escolha pelo menos uma pessoa')
  await expect(alerta).toContainText('Repetir por 1 a 12 semanas')
  await expect(ocorrencias(page)).toHaveCount(0)
})

test('não cria escala com início no passado', async ({ page }) => {
  await abrirEscalas(page, 'lider')
  const ontem = emSaoPaulo(-24 * 60 - 60).data
  await criar(page, { evento: 'Culto', local: 'Templo principal', data: ontem, inicio: '10:00', fim: '11:00', pessoas: ['Diego Rocha'] })
  await expect(page.getByRole('alert')).toContainText('O início precisa estar no futuro')
})

test('remover uma pessoa e excluir a escala do ministério enquanto não começou', async ({ page }) => {
  await abrirEscalas(page, 'lider')
  await criar(page, { evento: 'Culto de domingo, 19h', local: 'Templo principal', data: daquiA10Dias(), inicio: '19:00', fim: '21:00', pessoas: ['Diego Rocha', 'Bruno Lima'] })
  const o = ocorrencias(page)
  await expect(o).toContainText('Bruno Lima')
  await o.getByRole('button', { name: 'Remover Bruno Lima' }).click()
  await expect(o).not.toContainText('Bruno Lima')
  await expect(o).toContainText('Diego Rocha')
  await o.getByRole('button', { name: 'Excluir escala de Louvor' }).click()
  await expect(ocorrencias(page)).toHaveCount(0)

  // a ação ficou no Registro (visível ao administrador)
  await trocarPerfil(page, 'admin')
  await page.getByRole('navigation', { name: 'Menu principal' }).getByRole('link', { name: 'Configurações' }).click()
  await page.getByRole('navigation', { name: 'Configurações' }).getByRole('link', { name: 'Registro', exact: true }).click()
  await expect(page.getByRole('row').filter({ hasText: 'Escala criada' })).toContainText('Bruno Lima')
  await expect(page.getByRole('row').filter({ hasText: 'Escala do ministério excluída' })).toContainText('Louvor')
  await expect(page.getByRole('row').filter({ hasText: 'Pessoa removida da escala' })).toBeVisible()
})

test('escala cuja janela já abriu não pode ser alterada', async ({ page }) => {
  await abrirEscalas(page, 'lider')
  const logo = emSaoPaulo(10)
  const fim = emSaoPaulo(70)
  test.skip(logo.data !== fim.data, 'Perto da meia-noite o teste usaria dia seguinte')
  await criar(page, { evento: 'Ensaio geral', local: 'Templo principal', data: logo.data, inicio: logo.hora, fim: fim.hora, pessoas: ['Diego Rocha'] })
  const o = ocorrencias(page)
  await expect(o).toHaveCount(1)
  await o.getByRole('button', { name: 'Remover Diego Rocha' }).click()
  await expect(page.getByRole('alert')).toContainText('Esta escala já começou e não pode ser alterada')
  await expect(o).toContainText('Diego Rocha')
  await o.getByRole('button', { name: 'Excluir escala de Louvor' }).click()
  await expect(page.getByRole('alert')).toContainText('Esta escala já começou e não pode ser alterada')
  await expect(o).toHaveCount(1)
})

test('líder não vê controles para renomear ou excluir evento; o administrador vê', async ({ page }) => {
  await abrirEscalas(page, 'lider')
  await criar(page, { evento: 'Culto de domingo, 19h', local: 'Templo principal', data: daquiA10Dias(), inicio: '19:00', fim: '21:00', pessoas: ['Diego Rocha'] })
  await expect(ocorrencias(page)).toHaveCount(1)
  await expect(page.getByRole('button', { name: /Renomear evento/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Excluir evento/ })).toHaveCount(0)

  await trocarPerfil(page, 'admin')
  await page.getByRole('button', { name: 'Renomear evento Culto de domingo, 19h' }).click()
  await page.getByLabel('Novo nome do evento').fill('Culto da família')
  await page.getByRole('button', { name: 'Salvar nome do evento' }).click()
  await expect(ocorrencias(page).first()).toContainText('Culto da família')
  await page.getByRole('button', { name: 'Excluir evento Culto da família' }).click()
  await page.getByRole('button', { name: 'Confirmar exclusão' }).click()
  await expect(ocorrencias(page)).toHaveCount(0)
})

test('consulta não abre a tela de escalas', async ({ page }) => {
  await page.goto('/?demo=1')
  await page.getByLabel('Perfil de demonstração').selectOption('consulta')
  await expect(page.getByRole('heading', { name: 'Quem já chegou' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Menu principal' }).getByRole('link', { name: 'Escalas', exact: true })).toHaveCount(0)
  await page.evaluate(() => {
    history.pushState({}, '', '/escalas')
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  await expect(page.getByRole('heading', { name: 'Escalas', exact: true })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Quem já chegou' })).toBeVisible()
})

test('administrador não exclui evento que tem escala já iniciada', async ({ page }) => {
  await abrirEscalas(page, 'lider')
  const logo = emSaoPaulo(10)
  const fim = emSaoPaulo(70)
  test.skip(logo.data !== fim.data, 'Perto da meia-noite o teste usaria dia seguinte')
  await criar(page, { evento: 'Ensaio geral', local: 'Templo principal', data: logo.data, inicio: logo.hora, fim: fim.hora, pessoas: ['Diego Rocha'] })
  await expect(ocorrencias(page)).toHaveCount(1)
  await trocarPerfil(page, 'admin')
  await page.getByRole('button', { name: 'Excluir evento Ensaio geral' }).click()
  await page.getByRole('button', { name: 'Confirmar exclusão' }).click()
  await expect(page.getByRole('alert')).toContainText('Esta escala já começou e não pode ser alterada')
  await expect(ocorrencias(page)).toHaveCount(1)
})
