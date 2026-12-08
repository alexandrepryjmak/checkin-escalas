import { test, expect, type Page } from '@playwright/test'
import ExcelJS from 'exceljs'

async function abrirConfig(page: Page, secao: string, perfil = 'admin') {
  await page.goto('/?demo=1')
  if (perfil !== 'admin') await page.getByLabel('Perfil de demonstração').selectOption(perfil)
  await page.getByRole('navigation', { name: 'Menu principal' }).getByRole('link', { name: 'Configurações' }).click()
  await irPara(page, secao)
}

async function irPara(page: Page, secao: string) {
  await page.getByRole('navigation', { name: 'Configurações' }).getByRole('link', { name: secao, exact: true }).click()
}

async function planilhaDeTeste(linhas: unknown[][]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('Pessoas')
  for (const l of linhas) ws.addRow(l)
  return Buffer.from((await wb.xlsx.writeBuffer()) as ArrayBuffer)
}

test('a área de Configurações tem as oito seções', async ({ page }) => {
  await abrirConfig(page, 'Locais')
  await expect(page.getByRole('heading', { name: 'Configurações' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Configurações' }).getByRole('link')).toHaveText([
    'Locais', 'Ministérios', 'Estrutura', 'Tipos', 'Pessoas', 'Regras de chegada', 'Guarda de dados', 'Registro',
  ])
})

test('perfis que não são administrador não entram em Configurações', async ({ page }) => {
  await page.goto('/?demo=1')
  await page.getByLabel('Perfil de demonstração').selectOption('lider')
  await expect(page.getByRole('heading', { name: 'Quem já chegou' })).toBeVisible()
  await page.evaluate(() => {
    history.pushState({}, '', '/configuracoes/pessoas')
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  await expect(page.getByRole('heading', { name: 'Configurações' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Quem já chegou' })).toBeVisible()
})

test('admin cria um local clicando no mapa e define o raio; a ação vai para o Registro', async ({ page }) => {
  await abrirConfig(page, 'Locais')
  await expect(page.getByLabel('Raio em metros')).toHaveValue('100')
  await page.getByLabel('Nome do local').fill('Salão anexo')
  await page.getByLabel('Endereço').fill('Rua Exemplo, 200')
  await page.getByLabel('Mapa do local').click({ position: { x: 120, y: 90 } })
  const lat = Number(await page.getByLabel('Latitude').inputValue())
  const lng = Number(await page.getByLabel('Longitude').inputValue())
  expect(Number.isFinite(lat) && lat !== 0 && Math.abs(lat) <= 90).toBe(true)
  expect(Number.isFinite(lng) && lng !== 0 && Math.abs(lng) <= 180).toBe(true)
  await page.getByLabel('Raio em metros').fill('150')
  await page.getByRole('button', { name: 'Salvar local' }).click()
  const item = page.getByRole('listitem').filter({ hasText: 'Salão anexo' })
  await expect(item).toContainText('150 m')

  await irPara(page, 'Registro')
  const linha = page.getByRole('row').filter({ hasText: 'Local criado' })
  await expect(linha).toContainText('Ana Souza')
  await expect(linha).toContainText('Salão anexo')
})

test('local sem ponto no mapa não salva', async ({ page }) => {
  await abrirConfig(page, 'Locais')
  await page.getByLabel('Nome do local').fill('Sala sem ponto')
  await page.getByRole('button', { name: 'Salvar local' }).click()
  await expect(page.getByRole('alert')).toContainText('Escolha o ponto no mapa')
})

test('admin cadastra pessoa com perfil e ministérios; e-mail é normalizado e único', async ({ page }) => {
  await abrirConfig(page, 'Pessoas')
  await page.getByRole('button', { name: 'Nova pessoa' }).click()
  await page.getByLabel('Nome', { exact: true }).fill('Gabriel Costa')
  await page.getByLabel('E-mail Google').fill('  Gabriel.Costa@Exemplo.COM ')
  await page.locator('form').getByLabel('Perfil').selectOption('lider')
  await page.getByRole('checkbox', { name: 'Louvor' }).check()
  await page.getByRole('checkbox', { name: 'Mídia' }).check()
  await page.getByRole('button', { name: 'Salvar pessoa' }).click()
  const linha = page.getByRole('row').filter({ hasText: 'Gabriel Costa' })
  await expect(linha).toContainText('gabriel.costa@exemplo.com')
  await expect(linha).toContainText('Líder')
  await expect(linha).toContainText('Louvor, Mídia')

  await page.getByRole('button', { name: 'Nova pessoa' }).click()
  await page.getByLabel('Nome', { exact: true }).fill('Outro Gabriel')
  await page.getByLabel('E-mail Google').fill('gabriel.costa@exemplo.com')
  await page.getByRole('button', { name: 'Salvar pessoa' }).click()
  await expect(page.getByRole('alert')).toContainText('Este e-mail já está cadastrado')
})

test('e-mail inválido é recusado no formulário', async ({ page }) => {
  await abrirConfig(page, 'Pessoas')
  await page.getByRole('button', { name: 'Nova pessoa' }).click()
  await page.getByLabel('Nome', { exact: true }).fill('Sem Arroba')
  await page.getByLabel('E-mail Google').fill('sem-arroba')
  await page.getByRole('button', { name: 'Salvar pessoa' }).click()
  await expect(page.getByRole('alert')).toContainText('Informe um e-mail válido.')
})

test('desativar pessoa mantém o histórico: a pessoa continua na lista como inativa', async ({ page }) => {
  await abrirConfig(page, 'Pessoas')
  const linha = page.getByRole('row').filter({ hasText: 'Diego Rocha' })
  await linha.getByRole('button', { name: 'Desativar' }).click()
  await linha.getByRole('button', { name: 'Confirmar desativação' }).click()
  await expect(linha).toContainText('Inativa')
  await expect(linha.getByRole('button', { name: 'Desativar' })).toHaveCount(0)
  await irPara(page, 'Registro')
  await expect(page.getByRole('row').filter({ hasText: 'Pessoa desativada' })).toContainText('Diego Rocha')
})

test('o único administrador ativo não se desativa nem se rebaixa', async ({ page }) => {
  await abrirConfig(page, 'Pessoas')
  const ana = page.getByRole('row').filter({ hasText: 'Ana Souza' })
  await ana.getByRole('button', { name: 'Desativar' }).click()
  await ana.getByRole('button', { name: 'Confirmar desativação' }).click()
  await expect(page.getByRole('alert')).toContainText('única pessoa administradora ativa')
  await expect(ana).not.toContainText('Inativa')

  await ana.getByRole('button', { name: 'Editar' }).click()
  await page.locator('form').getByLabel('Perfil').selectOption('voluntario')
  await page.getByRole('button', { name: 'Salvar pessoa' }).click()
  await expect(page.getByRole('alert')).toContainText('única pessoa administradora ativa')
})

test('importa planilha: prévia com válidas e erros antes de gravar; ministério novo só após confirmar', async ({ page }) => {
  const arquivo = await planilhaDeTeste([
    ['Nome', 'E-mail', 'Ministério'],
    ['Hugo Alves', 'hugo.alves@exemplo.com', 'Coral'],
    ['Ana Souza', 'ana.souza@exemplo.com', 'Louvor'],
    ['Iara Pires', 'iara.pires@exemplo.com', 'louvor'],
    ['Sem Email', '', 'Mídia'],
    ['Hugo de novo', 'HUGO.ALVES@exemplo.com', ''],
    ['', 'sem.nome@exemplo.com', ''],
  ])
  await abrirConfig(page, 'Pessoas')
  await page.getByLabel('Planilha .xlsx').setInputFiles({
    name: 'pessoas.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: arquivo,
  })
  const previa = page.getByRole('region', { name: 'Prévia da importação' })
  await expect(previa.getByRole('heading', { name: 'Linhas válidas (3)' })).toBeVisible()
  await expect(previa.getByRole('heading', { name: 'Linhas com erro (3)' })).toBeVisible()
  await expect(previa.getByRole('row').filter({ hasText: 'Ana Souza' })).toContainText('já cadastrado')
  await expect(previa.getByRole('row').filter({ hasText: 'Hugo Alves' })).toContainText('novo')
  await expect(previa.getByRole('listitem').filter({ hasText: 'Linha 3' })).toHaveCount(0)
  await expect(previa.getByRole('listitem').filter({ hasText: 'Linha 5' })).toContainText('e-mail inválido')
  await expect(previa.getByRole('listitem').filter({ hasText: 'Linha 6' })).toContainText('repetido')
  await expect(previa.getByRole('listitem').filter({ hasText: 'Linha 7' })).toContainText('sem nome')
  await expect(previa.getByText('Serão criados os ministérios: Coral')).toBeVisible()
  // nada foi gravado ainda
  await expect(page.getByRole('row').filter({ hasText: 'Hugo Alves' })).toHaveCount(1) // só a da prévia

  await previa.getByRole('button', { name: 'Importar 2 pessoas' }).click()
  await expect(page.getByRole('status')).toContainText('2 pessoas importadas')
  await expect(page.getByRole('row').filter({ hasText: 'Hugo Alves' })).toContainText('Voluntário')
  await expect(page.getByRole('row').filter({ hasText: 'Hugo Alves' })).toContainText('Coral')
  await expect(page.getByRole('row').filter({ hasText: 'Iara Pires' })).toContainText('Louvor')

  await irPara(page, 'Ministérios')
  await expect(page.getByRole('listitem').filter({ hasText: 'Coral' })).toBeVisible()
  await irPara(page, 'Registro')
  const linha = page.getByRole('row').filter({ hasText: 'Pessoas importadas' })
  await expect(linha).toContainText('2')
  await expect(linha).not.toContainText('@')
})

test('Baixar modelo gera uma planilha .xlsx', async ({ page }) => {
  await abrirConfig(page, 'Pessoas')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Baixar modelo' }).click()
  expect((await download).suggestedFilename()).toBe('modelo-pessoas.xlsx')
})

test('planilha ilegível mostra mensagem clara', async ({ page }) => {
  await abrirConfig(page, 'Pessoas')
  await page.getByLabel('Planilha .xlsx').setInputFiles({ name: 'ruim.xlsx', mimeType: 'text/plain', buffer: Buffer.from('nada') })
  await expect(page.getByRole('alert')).toContainText('Não foi possível ler a planilha')
})

test('ministérios: cria e renomeia', async ({ page }) => {
  await abrirConfig(page, 'Ministérios')
  await page.getByLabel('Nome do ministério').fill('Infantil')
  await page.getByRole('button', { name: 'Adicionar ministério' }).click()
  const item = page.getByRole('listitem').filter({ hasText: 'Infantil' })
  await expect(item).toBeVisible()
  await item.getByRole('button', { name: 'Renomear' }).click()
  const edicao = page.getByRole('listitem').filter({ has: page.getByRole('button', { name: 'Salvar nome' }) })
  await edicao.getByLabel('Novo nome').fill('Crianças')
  await edicao.getByRole('button', { name: 'Salvar nome' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'Crianças' })).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: 'Infantil' })).toHaveCount(0)
})

test('regras: tolerância 20 salva e permanece; valor inválido mostra o erro e bloqueia o salvamento', async ({ page }) => {
  await abrirConfig(page, 'Regras de chegada')
  await expect(page.getByText('A localização só é lida no instante em que o voluntário toca em Cheguei. Esta regra não pode ser alterada.')).toBeVisible()
  const quemVe = page.getByRole('group', { name: 'Quem vê a distância aproximada de quem ainda não chegou' })
  await expect(quemVe.getByRole('checkbox', { name: 'Administrador' })).toBeChecked()
  await expect(quemVe.getByRole('checkbox', { name: 'Líder (dos próprios ministérios)' })).toBeChecked()
  await expect(page.getByLabel('Aviso antes do início (min)')).toHaveValue('10')
  await expect(page.getByLabel('A partir de quando o voluntário pode avisar a chegada (min)')).toHaveValue('30')
  await expect(page.getByLabel('Até quando aceita a confirmação de chegada (min)')).toHaveValue('60')
  await expect(page.getByLabel('Raio padrão dos locais (metros)')).toHaveValue('100')
  await page.getByLabel('Tolerância para chegada no horário (min)').fill('20')
  await page.getByRole('button', { name: 'Salvar regras' }).click()
  await expect(page.getByRole('status')).toContainText('Regras salvas')

  await irPara(page, 'Guarda de dados')
  await irPara(page, 'Regras de chegada')
  await expect(page.getByLabel('Tolerância para chegada no horário (min)')).toHaveValue('20')

  await page.getByLabel('Tolerância para chegada no horário (min)').fill('70')
  await expect(page.getByRole('alert')).toContainText('O fim da confirmação de chegada deve ser depois da tolerância para chegada no horário.')
  await expect(page.getByRole('button', { name: 'Salvar regras' })).toBeDisabled()
  await page.getByLabel('Tolerância para chegada no horário (min)').fill('20')
  await expect(page.getByRole('button', { name: 'Salvar regras' })).toBeEnabled()

  await irPara(page, 'Registro')
  await expect(page.getByRole('row').filter({ hasText: 'Regras de chegada alteradas' })).toContainText('Ana Souza')
})

test('guarda de dados: explica a exclusão diária e valida 1 a 60 meses', async ({ page }) => {
  await abrirConfig(page, 'Guarda de dados')
  await expect(page.getByText('apagados automaticamente, uma vez por dia')).toBeVisible()
  await page.getByLabel('Guardar registros por (meses)').fill('0')
  await expect(page.getByRole('alert')).toContainText('A guarda dos registros deve estar entre 1 e 60 meses.')
  await expect(page.getByRole('button', { name: 'Salvar guarda' })).toBeDisabled()
  await page.getByLabel('Guardar registros por (meses)').fill('6')
  await page.getByRole('button', { name: 'Salvar guarda' }).click()
  await expect(page.getByRole('status')).toContainText('Guarda salva')
})

test('a tela de locais cabe na largura do celular e na do computador', async ({ page }) => {
  for (const largura of [375, 1280]) {
    await page.setViewportSize({ width: largura, height: 800 })
    await abrirConfig(page, 'Locais')
    const sobra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(sobra).toBeLessThanOrEqual(0)
  }
})

test('regras: hora do lembrete da véspera começa em 18, salva 20 e recusa 24', async ({ page }) => {
  await abrirConfig(page, 'Regras de chegada')
  const campo = page.getByLabel('Hora do lembrete da véspera (0 a 23)')
  await expect(campo).toHaveValue('18')
  await campo.fill('24')
  await expect(page.getByRole('alert')).toContainText('A hora do lembrete da véspera deve ser um número inteiro de 0 a 23.')
  await expect(page.getByRole('button', { name: 'Salvar regras' })).toBeDisabled()
  await campo.fill('20')
  await page.getByRole('button', { name: 'Salvar regras' }).click()
  await expect(page.getByRole('status')).toContainText('Regras salvas')
  await irPara(page, 'Guarda de dados')
  await irPara(page, 'Regras de chegada')
  await expect(page.getByLabel('Hora do lembrete da véspera (0 a 23)')).toHaveValue('20')
})
