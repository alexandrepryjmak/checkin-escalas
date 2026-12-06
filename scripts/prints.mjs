// Gera as imagens do modo demonstração para o pull request: node scripts/prints.mjs
// Sobe o Vite numa porta própria, abre o app em /?demo=1&e2e=1 com relógio controlado e salva PNGs em docs/prints/.
// Só dados inventados. Se o Chromium do Playwright não estiver instalado, use
// PLAYWRIGHT_CHROME_PATH=/usr/bin/google-chrome node scripts/prints.mjs
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..')
const SAIDA = join(RAIZ, 'docs', 'prints')
const PORTA = 5199
const URL_BASE = `http://localhost:${PORTA}`

// Domingo, 10/01/2027, 16h00 em São Paulo. Culto das 18h às 20h: a janela abre 17h30, fecha 19h00.
const INICIO = new Date('2027-01-10T19:00:00Z')
const TEMPLO = { latitude: -26.2433, longitude: -48.6384, accuracy: 10 }
const LONGE = { latitude: -26.2613, longitude: -48.6384, accuracy: 10 }
const CELULAR = { width: 390, height: 844 }
const MESA = { width: 1280, height: 800 }

mkdirSync(SAIDA, { recursive: true })

const servidor = await createServer({ root: RAIZ, server: { port: PORTA, strictPort: true }, logLevel: 'error' })
await servidor.listen()
// idioma pt-BR também no navegador: os campos de data e hora mostram dd/mm/aaaa e 18:00
const navegador = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROME_PATH || undefined,
  args: ['--lang=pt-BR'],
  // no Linux o Chrome lê o idioma da interface (e o formato dos campos de data e hora) destas variáveis
  env: { ...process.env, LANG: 'pt_BR.UTF-8', LANGUAGE: 'pt_BR' },
})

async function novaPagina(viewport, geo) {
  const contexto = await navegador.newContext({
    viewport,
    deviceScaleFactor: viewport.width < 600 ? 1.5 : 1,
    // datas em dd/mm/aaaa e horas de Brasília, como o voluntário vê
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    ...(geo ? { geolocation: geo, permissions: ['geolocation'] } : {}),
  })
  const page = await contexto.newPage()
  await page.clock.install({ time: INICIO })
  await page.goto(`${URL_BASE}/?demo=1&e2e=1`)
  return { page, contexto }
}

const menu = (page, rotulo) => page.getByRole('navigation', { name: 'Menu principal' }).getByRole('link', { name: rotulo, exact: true }).click()
const perfil = (page, p) => page.getByLabel('Perfil de demonstração').selectOption(p)
// no celular a página inteira (termo e Perfil passam da altura da tela); na mesa, só a janela
const salvar = async (page, nome) => {
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({ path: join(SAIDA, `${nome}.png`), fullPage: page.viewportSize().width < 600 })
}
const aguardar = (page) => page.waitForTimeout(300)

async function preencherEscala(page, ministerio, pessoas, local = 'Templo principal') {
  const form = page.getByRole('form', { name: 'Nova escala' })
  const lista = (nome) => form.getByRole('combobox', { name: nome, exact: true })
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
  await lista('Ministério').selectOption({ label: ministerio })
  for (const p of pessoas) await form.getByRole('checkbox', { name: p, exact: true }).check()
  return form
}

async function criarEscala(page, ...args) {
  const form = await preencherEscala(page, ...args)
  await form.getByRole('button', { name: 'Criar escala' }).click()
  await page.getByRole('status').filter({ hasText: 'Escala criada' }).waitFor()
}

/** Voluntário (Diego) no celular: o administrador o escala no templo e a página passa para o perfil dele. */
async function voluntario(geo) {
  const { page, contexto } = await novaPagina(CELULAR, geo)
  await menu(page, 'Escalas')
  await criarEscala(page, 'Louvor', ['Diego Rocha'])
  await perfil(page, 'voluntario')
  await page.getByRole('heading', { name: 'Início', exact: true }).waitFor()
  return { page, contexto }
}

try {
  // Voluntário no local: termo, botão Cheguei, chegada confirmada, Perfil
  {
    const { page, contexto } = await voluntario(TEMPLO)
    await page.getByRole('button', { name: 'Aceitar o termo' }).waitFor()
    await aguardar(page)
    await salvar(page, 'voluntario-1-termo')
    await page.getByRole('button', { name: 'Aceitar o termo' }).click()
    await page.clock.fastForward('01:45:00')
    const botao = page.getByRole('button', { name: 'Cheguei' })
    await botao.waitFor()
    await aguardar(page)
    await salvar(page, 'voluntario-2-inicio-janela-aberta')
    await botao.click()
    await page.getByText('Chegada confirmada às 17:45').waitFor()
    await aguardar(page)
    await salvar(page, 'voluntario-3-chegada-confirmada')
    await menu(page, 'Perfil')
    await page.getByRole('heading', { name: 'Perfil', exact: true }).waitFor()
    await aguardar(page)
    await salvar(page, 'voluntario-5-perfil')
    await contexto.close()
  }

  // Voluntário que ainda não chegou ao local
  {
    const { page, contexto } = await voluntario(LONGE)
    await page.getByRole('button', { name: 'Aceitar o termo' }).click()
    await page.clock.fastForward('01:40:00')
    await page.getByRole('button', { name: 'Cheguei' }).click()
    await page.getByText('Parece que você ainda não está no local. Toque em Cheguei quando chegar.').waitFor()
    await aguardar(page)
    await salvar(page, 'voluntario-4-ainda-nao-chegou')
    await contexto.close()
  }

  // Gestão: Pessoas, Regras de chegada, Escalas, Quem já chegou (líder), Participação
  {
    const { page, contexto } = await novaPagina(MESA)
    await menu(page, 'Configurações')
    const sub = (nome) => page.getByRole('navigation', { name: 'Configurações' }).getByRole('link', { name: nome, exact: true }).click()
    await sub('Pessoas')
    await page.getByRole('button', { name: 'Nova pessoa' }).click()
    await page.getByLabel('Nome', { exact: true }).fill('Gabriela Alves')
    await page.getByLabel('E-mail Google').fill('gabriela.alves@exemplo.com')
    await page.getByRole('checkbox', { name: 'Louvor' }).check()
    await page.getByRole('button', { name: 'Salvar pessoa' }).click()
    await page.getByRole('row').filter({ hasText: 'Gabriela Alves' }).waitFor()
    await aguardar(page)
    await salvar(page, 'gestao-1-configuracoes-pessoas')
    await sub('Regras de chegada')
    await page.getByRole('heading', { name: 'Regras de chegada' }).waitFor()
    await aguardar(page)
    await salvar(page, 'gestao-2-regras-de-chegada')

    await menu(page, 'Escalas')
    await preencherEscala(page, 'Louvor', ['Diego Rocha', 'Bruno Lima', 'Gabriela Alves'])
    await aguardar(page)
    await salvar(page, 'gestao-3-escalas-formulario')
    await page.getByRole('form', { name: 'Nova escala' }).getByRole('button', { name: 'Criar escala' }).click()
    await page.getByRole('status').filter({ hasText: 'Escala criada' }).waitFor()
    await criarEscala(page, 'Recepção', ['Elisa Martins'])

    // 17h45 Diego chega, 17h50 Bruno toca de longe, 18h20 Gabriela chega depois do início
    const toque = (nome, p) => page.evaluate(([n, la, ln]) => window.__demo.checkin(n, la, ln), [nome, p.latitude, p.longitude])
    await page.clock.fastForward('01:45:00')
    await toque('Diego Rocha', TEMPLO)
    await page.clock.fastForward('00:05:00')
    await toque('Bruno Lima', LONGE)
    await page.clock.fastForward('00:30:00')
    await toque('Gabriela Alves', TEMPLO)
    await page.clock.fastForward('00:20:00')

    await perfil(page, 'lider')
    await menu(page, 'Quem já chegou')
    await page.getByRole('heading', { name: 'Quem já chegou', exact: true }).waitFor()
    await page.getByTestId('pessoa-linha').filter({ hasText: 'Bruno Lima' }).getByText('a cerca de 2,0 km do local').waitFor()
    await aguardar(page)
    await salvar(page, 'gestao-4-quem-ja-chegou')

    // 19h05: a janela fechou; a participação já conta todos
    await page.clock.fastForward('00:25:00')
    await perfil(page, 'admin')
    await menu(page, 'Participação')
    await page.getByRole('table', { name: 'Participação por pessoa' }).waitFor()
    await aguardar(page)
    await salvar(page, 'gestao-5-participacao')
    await contexto.close()
  }

  // Dono da plataforma: Igrejas e Números
  {
    const { page, contexto } = await novaPagina(MESA)
    await perfil(page, 'dono')
    await page.getByRole('heading', { name: 'Igrejas' }).waitFor()
    await page.getByLabel('Nome da igreja').fill('Igreja Exemplo')
    await page.getByLabel('Cidade').fill('Cidade Exemplo')
    await page.getByLabel('E-mail do administrador').fill('admin@igrejaexemplo.com')
    await page.getByRole('button', { name: 'Criar igreja' }).click()
    await page.getByRole('status').filter({ hasText: 'Igreja criada' }).waitFor()
    await aguardar(page)
    await salvar(page, 'dono-1-igrejas')
    await menu(page, 'Números')
    await page.getByRole('table', { name: 'Números por igreja' }).waitFor()
    await aguardar(page)
    await salvar(page, 'dono-2-numeros')
    await contexto.close()
  }
  console.log(`Imagens salvas em ${SAIDA}`)
} finally {
  await navegador.close()
  await servidor.close()
}
