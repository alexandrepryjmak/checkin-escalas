import { test, expect, type Page } from '@playwright/test'

// O resultado de Notification.permission depende do navegador: o Chrome instalado começa em "default",
// mas o Chromium headless do Playwright (o da CI) pode começar em "denied", e então o app mostra o cartão
// de "negado", sem o botão. Para o teste valer igual nos dois, instala-se antes do app uma Notification
// controlada: começa em "default", conta os pedidos e responde "granted" só quando alguém pede.
async function instalarNotificacaoControlada(page: Page, inicial: NotificationPermission = 'default') {
  await page.addInitScript((inicial) => {
    const w = window as unknown as { __pedidosPermissao: number }
    w.__pedidosPermissao = 0
    let permissao: NotificationPermission = inicial
    class NotificacaoControlada {
      static get permission(): NotificationPermission {
        return permissao
      }
      static requestPermission(): Promise<NotificationPermission> {
        w.__pedidosPermissao++
        permissao = 'granted'
        return Promise.resolve(permissao)
      }
    }
    Object.defineProperty(window, 'Notification', { value: NotificacaoControlada, configurable: true, writable: true })
  }, inicial)
}
const pedidos = (page: Page) => page.evaluate(() => (window as unknown as { __pedidosPermissao: number }).__pedidosPermissao)

test('o cartão de avisos aparece em Início, a página não pede permissão ao carregar e só o toque pede', async ({ page }) => {
  await instalarNotificacaoControlada(page)
  await page.goto('/?demo=1')
  await page.getByLabel('Perfil de demonstração').selectOption('voluntario')
  await expect(page.getByRole('heading', { name: 'Início', exact: true })).toBeVisible()

  const cartao = page.getByTestId('cartao-avisos')
  await expect(cartao).toBeVisible()
  await expect(cartao.getByRole('heading', { name: 'Avisos no celular' })).toBeVisible()
  await expect(cartao.getByText('Avisos desligados', { exact: true })).toBeVisible()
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
  await instalarNotificacaoControlada(page)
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

test('cartão de avisos: desligados, depois ativos com aviso de teste', async ({ page }) => {
  await instalarNotificacaoControlada(page)
  await page.goto('/?demo=1')
  await page.getByLabel('Perfil de demonstração').selectOption('voluntario')
  const cartao = page.getByTestId('cartao-avisos')
  await expect(cartao.getByText('Avisos desligados', { exact: true })).toBeVisible()
  await expect(cartao.getByRole('button', { name: 'Enviar aviso de teste' })).toHaveCount(0)

  await cartao.getByRole('button', { name: 'Ativar avisos' }).click()
  await expect(cartao.getByText('Avisos ativos neste aparelho', { exact: true })).toBeVisible()
  await expect(cartao.getByRole('button', { name: 'Ativar avisos' })).toHaveCount(0)
  await cartao.getByRole('button', { name: 'Enviar aviso de teste' }).click()
  await expect(cartao.getByRole('status')).toHaveText('Aviso de teste enviado para 1 aparelho.')
})

test('cartão de avisos: bloqueados mostra o passo a passo e não oferece ativar', async ({ page }) => {
  await instalarNotificacaoControlada(page, 'denied')
  await page.goto('/?demo=1')
  await page.getByLabel('Perfil de demonstração').selectOption('voluntario')
  const cartao = page.getByTestId('cartao-avisos')
  await expect(cartao.getByText('Bloqueados', { exact: true })).toBeVisible()
  await expect(cartao.getByText(/toque no cadeado ao lado do endereço/)).toBeVisible()
  await expect(cartao.getByText(/abra Ajustes, Notificações/)).toBeVisible()
  await expect(cartao.getByRole('button', { name: 'Ativar avisos' })).toHaveCount(0)
  expect(await pedidos(page)).toBe(0)
})

test.describe('no iPhone fora do app instalado', () => {
  test.use({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1' })
  test('o cartão mostra primeiro o passo de instalar na tela de início', async ({ page }) => {
    await instalarNotificacaoControlada(page)
    await page.goto('/?demo=1')
    await page.getByLabel('Perfil de demonstração').selectOption('voluntario')
    const cartao = page.getByTestId('cartao-avisos')
    await expect(cartao.getByRole('list', { name: 'Como instalar no iPhone' })).toBeVisible()
    await expect(cartao.getByText('Toque em Adicionar à Tela de Início.')).toBeVisible()
    await expect(cartao.getByRole('button', { name: 'Ativar avisos' })).toHaveCount(0)
  })
})

test('o cartão de avisos aparece para o líder em Quem já chegou, falando do resumo', async ({ page }) => {
  await instalarNotificacaoControlada(page)
  await page.goto('/?demo=1')
  await page.getByLabel('Perfil de demonstração').selectOption('lider')
  await expect(page.getByRole('heading', { name: 'Quem já chegou', exact: true })).toBeVisible()
  const cartao = page.getByTestId('cartao-avisos')
  await expect(cartao).toBeVisible()
  await expect(cartao.getByText(/resumo de quem já chegou/)).toBeVisible()
  await cartao.getByRole('button', { name: 'Ativar avisos' }).click()
  await expect(cartao.getByText('Avisos ativos neste aparelho', { exact: true })).toBeVisible()
})

test('o perfil consulta não vê o cartão de avisos em Quem já chegou (não recebe o resumo)', async ({ page }) => {
  await instalarNotificacaoControlada(page)
  await page.goto('/?demo=1')
  await page.getByLabel('Perfil de demonstração').selectOption('consulta')
  await expect(page.getByRole('heading', { name: 'Quem já chegou', exact: true })).toBeVisible()
  await page.waitForTimeout(500)
  await expect(page.getByTestId('cartao-avisos')).toHaveCount(0)
})

test('quem dispensou o cartão da versão 1 ainda vê o cartão novo', async ({ page }) => {
  await instalarNotificacaoControlada(page)
  await page.addInitScript(() => localStorage.setItem('avisos-cartao-dispensado', '1'))
  await page.goto('/?demo=1')
  await page.getByLabel('Perfil de demonstração').selectOption('voluntario')
  await expect(page.getByTestId('cartao-avisos')).toBeVisible()
})

test('aviso de teste repetido em menos de 30 s pede para aguardar', async ({ page }) => {
  await instalarNotificacaoControlada(page)
  await page.goto('/?demo=1')
  await page.getByLabel('Perfil de demonstração').selectOption('voluntario')
  const cartao = page.getByTestId('cartao-avisos')
  await cartao.getByRole('button', { name: 'Ativar avisos' }).click()
  await cartao.getByRole('button', { name: 'Enviar aviso de teste' }).click()
  await expect(cartao.getByRole('status')).toHaveText('Aviso de teste enviado para 1 aparelho.')
  await cartao.getByRole('button', { name: 'Enviar aviso de teste' }).click()
  await expect(cartao.getByRole('alert')).toHaveText(/^Aguarde \d+ segundos? para enviar outro aviso de teste\.$/)
})
