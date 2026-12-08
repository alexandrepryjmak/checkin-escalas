import { test, expect, type Page } from '@playwright/test'

async function entrarComo(page: Page, perfil: string) {
  await page.goto('/?demo=1')
  await page.getByLabel('Perfil de demonstração').selectOption(perfil)
}

const menu = (page: Page) => page.getByRole('navigation', { name: 'Menu principal' }).getByRole('link')

const casos: [string, string[]][] = [
  ['voluntario', ['Início', 'Histórico', 'Perfil']],
  ['lider', ['Quem já chegou', 'Painel', 'Escalas', 'Relatórios', 'Minhas escalas']],
  ['consulta', ['Quem já chegou', 'Painel', 'Relatórios', 'Minhas escalas']],
  ['admin', ['Quem já chegou', 'Painel', 'Escalas', 'Relatórios', 'Configurações', 'Minhas escalas']],
  ['dono', ['Igrejas', 'Números']],
]

for (const [perfil, itens] of casos) {
  test(`perfil ${perfil} vê o próprio menu`, async ({ page }) => {
    await entrarComo(page, perfil)
    await expect(menu(page)).toHaveText(itens)
  })
}

test('voluntário sem aceite vê o termo e não consegue avisar a chegada', async ({ page }) => {
  await entrarComo(page, 'voluntario')
  await expect(page.getByRole('heading', { name: 'Termo de consentimento' })).toBeVisible()
  await expect(page.getByText('Texto em validação jurídica')).toBeVisible()
  // sem escala na janela não há botão; o bloqueio do botão com escala aberta está em checkin.spec.ts
  await expect(page.getByText('Aceite o termo para avisar sua chegada', { exact: true })).toBeVisible()
})

test('aceitar o termo libera o aviso de chegada e o Perfil permite revogar', async ({ page }) => {
  await entrarComo(page, 'voluntario')
  await page.getByRole('button', { name: 'Aceitar o termo' }).click()
  await expect(page.getByText('Aceite o termo para avisar sua chegada', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Termo de consentimento' })).toHaveCount(0)

  await menu(page).filter({ hasText: 'Perfil' }).click()
  await page.getByRole('button', { name: 'Revogar consentimento' }).click()
  await page.getByRole('button', { name: 'Confirmar revogação' }).click()
  await menu(page).filter({ hasText: 'Início' }).click()
  await expect(page.getByText('Aceite o termo para avisar sua chegada', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Termo de consentimento' })).toBeVisible()
})

test('as telas de gestão não pedem o termo', async ({ page }) => {
  await entrarComo(page, 'lider')
  await expect(page.getByRole('heading', { name: 'Quem já chegou' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Termo de consentimento' })).toHaveCount(0)
})

test('líder sem aceite: Quem já chegou livre, Minhas escalas pede o termo e libera depois', async ({ page }) => {
  await entrarComo(page, 'lider')
  await expect(page.getByRole('heading', { name: 'Quem já chegou' })).toBeVisible()
  await menu(page).filter({ hasText: 'Minhas escalas' }).click()
  await expect(page.getByRole('heading', { name: 'Termo de consentimento' })).toBeVisible()
  await expect(page.getByText('Aceite o termo para avisar sua chegada', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Aceitar o termo' }).click()
  await expect(page.getByText('Aceite o termo para avisar sua chegada', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Perfil', exact: true })).toBeVisible()
  await menu(page).filter({ hasText: 'Quem já chegou' }).click()
  await expect(page.getByRole('heading', { name: 'Quem já chegou' })).toBeVisible()
})
