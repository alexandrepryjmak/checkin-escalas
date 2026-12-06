import { test, expect, type Page } from '@playwright/test'

async function entrarComoDono(page: Page) {
  await page.goto('/?demo=1')
  await page.getByLabel('Perfil de demonstração').selectOption('dono')
  await expect(page.getByRole('navigation', { name: 'Menu principal' }).getByRole('link')).toHaveText(['Igrejas', 'Números'])
}

const menu = (page: Page, rotulo: string) => page.getByRole('navigation', { name: 'Menu principal' }).getByRole('link', { name: rotulo })

async function criar(page: Page, nome: string, email: string, fuso?: string) {
  await page.getByLabel('Nome da igreja').fill(nome)
  await page.getByLabel('Cidade').fill('Cidade Exemplo')
  if (fuso) await page.getByLabel('Fuso horário', { exact: true }).selectOption(fuso)
  await page.getByLabel('E-mail do administrador').fill(email)
  await page.getByRole('button', { name: 'Criar igreja' }).click()
}

test('o dono cria uma igreja, ela aparece na lista e em Números com zeros', async ({ page }) => {
  await entrarComoDono(page)
  await expect(page.getByRole('heading', { name: 'Igrejas' })).toBeVisible()
  await expect(page.getByLabel('Fuso horário', { exact: true })).toHaveValue('America/Sao_Paulo')
  await criar(page, 'Igreja Exemplo', 'admin@igrejaexemplo.com', 'America/Manaus')
  await expect(page.getByRole('status')).toContainText('Igreja criada')
  const linha = page.getByRole('listitem').filter({ hasText: 'Igreja Exemplo' })
  await expect(linha).toContainText('Cidade Exemplo')
  await expect(linha).toContainText('America/Manaus')
  await expect(linha).toContainText('Ativa')
  // o e-mail do administrador não é listado: o dono não lê pessoas
  await expect(page.getByText('admin@igrejaexemplo.com')).toHaveCount(0)
  await expect(page.getByLabel('Nome da igreja')).toHaveValue('')

  await menu(page, 'Números').click()
  await expect(page.getByRole('heading', { name: 'Números' })).toBeVisible()
  await expect(page.getByText('Você vê apenas totais. Nomes, escalas e localização ficam visíveis só para cada igreja.')).toBeVisible()
  const tabela = page.getByRole('table', { name: 'Números por igreja' })
  await expect(tabela.getByRole('row', { name: /Igreja Exemplo/ }).getByRole('cell')).toHaveText(['Igreja Exemplo', 'Cidade Exemplo', 'Ativa', '1', '0', '0'])
  await expect(tabela.getByRole('row', { name: /Total/ }).getByRole('cell')).toContainText(['Total'])
})

test('e-mail inválido, nome em branco e fuso inválido são recusados com mensagem', async ({ page }) => {
  await entrarComoDono(page)
  await criar(page, 'Igreja Exemplo', 'sem-arroba')
  await expect(page.getByRole('alert')).toContainText('Informe um e-mail válido para o administrador')
  await expect(page.getByRole('listitem').filter({ hasText: 'Igreja Exemplo' })).toHaveCount(0)

  await page.getByLabel('Nome da igreja').fill('   ')
  await page.getByLabel('E-mail do administrador').fill('admin@igrejaexemplo.com')
  await page.getByRole('button', { name: 'Criar igreja' }).click()
  await expect(page.getByRole('alert')).toContainText('Informe o nome da igreja')

  await page.getByLabel('Nome da igreja').fill('Igreja Exemplo')
  await page.getByLabel('Fuso horário', { exact: true }).selectOption('outro')
  await page.getByLabel('Nome do fuso horário').fill('Marte/Olimpo')
  await page.getByRole('button', { name: 'Criar igreja' }).click()
  await expect(page.getByRole('alert')).toContainText('Fuso horário inválido')

  await page.getByLabel('Nome do fuso horário').fill('Europe/Lisbon')
  await page.getByRole('button', { name: 'Criar igreja' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'Igreja Exemplo' })).toContainText('Europe/Lisbon')
})

test('desativar pede confirmação e explica o efeito; reativar volta ao normal', async ({ page }) => {
  await entrarComoDono(page)
  await criar(page, 'Igreja Exemplo', 'admin@igrejaexemplo.com')
  const linha = page.getByRole('listitem').filter({ hasText: 'Igreja Exemplo' })
  await linha.getByRole('button', { name: 'Desativar' }).click()
  await expect(linha.getByText('As pessoas desta igreja perdem o acesso até a reativação.')).toBeVisible()
  await linha.getByRole('button', { name: 'Cancelar' }).click()
  await expect(linha).toContainText('Ativa')

  await linha.getByRole('button', { name: 'Desativar' }).click()
  await linha.getByRole('button', { name: 'Confirmar desativação' }).click()
  await expect(linha).toContainText('Inativa')
  await menu(page, 'Números').click()
  await expect(page.getByRole('table', { name: 'Números por igreja' }).getByRole('row', { name: /Igreja Exemplo/ }).getByRole('cell').nth(2)).toHaveText('Inativa')

  await menu(page, 'Igrejas').click()
  await linha.getByRole('button', { name: 'Reativar' }).click()
  await expect(linha).toContainText('Ativa')
  await expect(linha.getByRole('button', { name: 'Desativar' })).toBeVisible()
})

test('adicionar administrador a uma igreja existente', async ({ page }) => {
  await entrarComoDono(page)
  await criar(page, 'Igreja Exemplo', 'errado@igrejaexemplo.com')
  const linha = page.getByRole('listitem').filter({ hasText: 'Igreja Exemplo' })
  await linha.getByRole('button', { name: 'Adicionar administrador' }).click()
  await linha.getByLabel('E-mail do novo administrador').fill('sem-arroba')
  await linha.getByRole('button', { name: 'Adicionar', exact: true }).click()
  await expect(linha.getByRole('alert')).toContainText('Informe um e-mail válido para o administrador')
  await linha.getByLabel('E-mail do novo administrador').fill('certo@igrejaexemplo.com')
  await linha.getByRole('button', { name: 'Adicionar', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Administrador adicionado')
  await menu(page, 'Números').click()
  await expect(page.getByRole('table', { name: 'Números por igreja' }).getByRole('row', { name: /Igreja Exemplo/ }).getByRole('cell').nth(3)).toHaveText('2')
})

test('o e-mail do próprio dono é recusado como administrador e a tela avisa do Registro', async ({ page }) => {
  await entrarComoDono(page)
  await expect(page.getByText('Cada administrador que você adiciona fica registrado no Registro da igreja.')).toBeVisible()
  await criar(page, 'Igreja Exemplo', 'igor.teles@exemplo.com')
  await expect(page.getByRole('alert')).toContainText('O dono da plataforma não pode ser administrador de uma igreja')
  await expect(page.getByRole('listitem').filter({ hasText: 'Igreja Exemplo' })).toHaveCount(0)
})

test('quem não é dono não abre Igrejas nem Números', async ({ page }) => {
  await page.goto('/?demo=1')
  for (const perfil of ['admin', 'lider', 'consulta', 'voluntario']) {
    await page.getByLabel('Perfil de demonstração').selectOption(perfil)
    await expect(menu(page, 'Igrejas')).toHaveCount(0)
    await expect(menu(page, 'Números')).toHaveCount(0)
    for (const caminho of ['/igrejas', '/numeros']) {
      await page.evaluate((c) => {
        history.pushState({}, '', c)
        window.dispatchEvent(new PopStateEvent('popstate'))
      }, caminho)
      await expect(page.getByRole('heading', { name: 'Igrejas' })).toHaveCount(0)
      await expect(page.getByRole('heading', { name: 'Números' })).toHaveCount(0)
      await expect(page.getByLabel('Nome da igreja')).toHaveCount(0)
    }
  }
})
