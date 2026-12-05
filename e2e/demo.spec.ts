import { test, expect } from '@playwright/test'

test('modo demonstração mostra o nome do app e o selo', async ({ page }) => {
  await page.goto('/?demo=1')
  await expect(page.getByRole('heading', { name: 'Check-in de Escalas' })).toBeVisible()
  await expect(page.getByText('Demonstração', { exact: true })).toBeVisible()
})

test('troca de perfil no modo demonstração oferece os cinco perfis', async ({ page }) => {
  await page.goto('/?demo=1')
  const seletor = page.getByLabel('Perfil de demonstração')
  await expect(seletor.locator('option')).toHaveText([
    'Administrador',
    'Líder',
    'Consulta',
    'Voluntário',
    'Dono da plataforma',
  ])
  await seletor.selectOption('lider')
  await expect(page.getByText('Perfil atual: Líder')).toBeVisible()
})
