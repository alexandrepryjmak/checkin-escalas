import { test, expect, type Page } from '@playwright/test'

async function entrarComo(page: Page, perfil: string) {
  await page.goto('/?demo=1')
  await page.getByLabel('Perfil de demonstração').selectOption(perfil)
}

const menu = (page: Page) => page.getByRole('navigation', { name: 'Menu principal' }).getByRole('link')

const casos: [string, string[]][] = [
  ['voluntario', ['Início', 'Histórico', 'Perfil']],
  ['lider', ['Painel', 'Escalas', 'Relatório', 'Minhas escalas']],
  ['consulta', ['Painel', 'Relatório', 'Minhas escalas']],
  ['admin', ['Painel', 'Escalas', 'Relatório', 'Configurações', 'Minhas escalas']],
  ['dono', ['Igrejas', 'Números']],
]

for (const [perfil, itens] of casos) {
  test(`perfil ${perfil} vê o próprio menu`, async ({ page }) => {
    await entrarComo(page, perfil)
    await expect(menu(page)).toHaveText(itens)
  })
}

test('voluntário sem aceite vê o termo e o check-in fica indisponível', async ({ page }) => {
  await entrarComo(page, 'voluntario')
  await expect(page.getByRole('heading', { name: 'Termo de consentimento' })).toBeVisible()
  await expect(page.getByText('Texto em validação jurídica')).toBeVisible()
  const botao = page.getByRole('button', { name: 'Fazer check-in' })
  await expect(botao).toBeDisabled()
  await expect(page.getByText('Aceite o termo para liberar o check-in')).toBeVisible()
})

test('aceitar o termo libera o check-in e o Perfil permite revogar', async ({ page }) => {
  await entrarComo(page, 'voluntario')
  await page.getByRole('button', { name: 'Aceitar o termo' }).click()
  await expect(page.getByRole('button', { name: 'Fazer check-in' })).toBeEnabled()
  await expect(page.getByRole('heading', { name: 'Termo de consentimento' })).toHaveCount(0)

  await menu(page).filter({ hasText: 'Perfil' }).click()
  await page.getByRole('button', { name: 'Revogar consentimento' }).click()
  await menu(page).filter({ hasText: 'Início' }).click()
  await expect(page.getByRole('button', { name: 'Fazer check-in' })).toBeDisabled()
  await expect(page.getByRole('heading', { name: 'Termo de consentimento' })).toBeVisible()
})

test('as telas de gestão não pedem o termo', async ({ page }) => {
  await entrarComo(page, 'lider')
  await expect(page.getByRole('heading', { name: 'Painel' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Termo de consentimento' })).toHaveCount(0)
})

test('líder sem aceite: Painel livre, Minhas escalas pede o termo e libera depois', async ({ page }) => {
  await entrarComo(page, 'lider')
  await expect(page.getByRole('heading', { name: 'Painel' })).toBeVisible()
  await menu(page).filter({ hasText: 'Minhas escalas' }).click()
  await expect(page.getByRole('heading', { name: 'Termo de consentimento' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Fazer check-in' })).toBeDisabled()
  await expect(page.getByText('Aceite o termo para liberar o check-in')).toBeVisible()
  await page.getByRole('button', { name: 'Aceitar o termo' }).click()
  await expect(page.getByRole('button', { name: 'Fazer check-in' })).toBeEnabled()
  await expect(page.getByText('Aceite o termo para liberar o check-in')).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Perfil', exact: true })).toBeVisible()
  await menu(page).filter({ hasText: 'Painel' }).click()
  await expect(page.getByRole('heading', { name: 'Painel' })).toBeVisible()
})
