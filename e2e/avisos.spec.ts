import { test, expect, type Page } from '@playwright/test'

// Conta as chamadas a Notification.requestPermission sem mudar o resultado do navegador.
async function contarPedidosDePermissao(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __pedidosPermissao: number }
    w.__pedidosPermissao = 0
    const original = Notification.requestPermission.bind(Notification)
    Notification.requestPermission = ((...args: Parameters<typeof original>) => {
      w.__pedidosPermissao++
      return original(...args)
    }) as typeof Notification.requestPermission
  })
}
const pedidos = (page: Page) => page.evaluate(() => (window as unknown as { __pedidosPermissao: number }).__pedidosPermissao)

test('o cartão de avisos aparece em Início, a página não pede permissão ao carregar e só o toque pede', async ({ page }) => {
  await contarPedidosDePermissao(page)
  await page.goto('/?demo=1')
  await page.getByLabel('Perfil de demonstração').selectOption('voluntario')
  await expect(page.getByRole('heading', { name: 'Início', exact: true })).toBeVisible()

  const cartao = page.getByTestId('cartao-avisos')
  await expect(cartao).toBeVisible()
  await expect(cartao.getByRole('button', { name: 'Ativar avisos' })).toBeVisible()
  await page.waitForTimeout(500)
  expect(await pedidos(page)).toBe(0)

  // Perfil mostra o estado e o botão, também sem pedir nada
  await page.getByRole('navigation', { name: 'Menu principal' }).getByRole('link', { name: 'Perfil', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Avisos no celular' })).toBeVisible()
  await expect(page.getByText('Os avisos estão desativados neste aparelho.')).toBeVisible()
  expect(await pedidos(page)).toBe(0)

  // o toque no botão é o único momento em que a permissão é pedida
  await page.getByRole('button', { name: 'Ativar avisos' }).click()
  await expect.poll(() => pedidos(page)).toBe(1)
})

test('o cartão pode ser dispensado e a tela Instalar abre pelo Perfil', async ({ page }) => {
  await page.goto('/?demo=1')
  await page.getByLabel('Perfil de demonstração').selectOption('voluntario')
  const cartao = page.getByTestId('cartao-avisos')
  await expect(cartao).toBeVisible()
  await cartao.getByRole('button', { name: 'Agora não' }).click()
  await expect(cartao).toHaveCount(0)

  await page.getByRole('navigation', { name: 'Menu principal' }).getByRole('link', { name: 'Perfil', exact: true }).click()
  await page.getByRole('link', { name: 'Instalar o app e ajustar os avisos' }).click()
  await expect(page.getByRole('heading', { name: 'Avisos no celular' })).toBeVisible()
})
