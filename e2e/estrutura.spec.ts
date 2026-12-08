import { test, expect, type Page } from '@playwright/test'

// Estrutura ministerial, funções e tipos (versão 2). Tudo no modo demonstração: o estado vive na página,
// então o teste navega pelo menu e troca de perfil sem recarregar.
const FUSO = 'America/Sao_Paulo'

/** Uma data bem à frente, no relógio de São Paulo, para o teste não depender do dia em que roda. */
function daquiA10Dias(): string {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' })
  return f.format(new Date(Date.now() + 10 * 24 * 3600_000))
}

const menu = (page: Page) => page.getByRole('navigation', { name: 'Menu principal' })
const config = (page: Page) => page.getByRole('navigation', { name: 'Configurações' })

async function abrirConfig(page: Page, secao: string) {
  await menu(page).getByRole('link', { name: 'Configurações', exact: true }).click()
  await config(page).getByRole('link', { name: secao, exact: true }).click()
}

const unidade = (page: Page, nome: string) => page.locator(`[data-testid="unidade"][data-unidade="${nome}"]`)

test('admin cria nível, unidade, função e tipos, escala uma pessoa com função e o voluntário vê a função', async ({ page }) => {
  await page.goto('/?demo=1')

  // ---- nível e unidade ----
  await abrirConfig(page, 'Estrutura')
  await expect(page.getByRole('heading', { name: 'Estrutura', exact: true })).toBeVisible()
  const organograma = page.getByRole('region', { name: 'Organograma' })
  await expect(organograma.getByTestId('organograma-linha').first()).toContainText('Campus Centro')

  const novoNivel = page.getByRole('form', { name: 'Novo nível' })
  await novoNivel.getByLabel('Nome do novo nível').fill('Equipe')
  await novoNivel.getByLabel('Ordem do novo nível').fill('4')
  await novoNivel.getByRole('button', { name: 'Adicionar nível' }).click()
  await expect(page.getByRole('button', { name: 'Editar nível Equipe' })).toBeVisible()

  const novaUnidade = page.getByRole('form', { name: 'Nova unidade' })
  await novaUnidade.getByLabel('Nome da nova unidade').fill('Banda jovem')
  await novaUnidade.getByLabel('Nível da nova unidade').selectOption({ label: 'Equipe' })
  const acimaDaNova = novaUnidade.getByLabel('Unidade acima da nova')
  await acimaDaNova.selectOption((await acimaDaNova.locator('option', { hasText: 'Música' }).getAttribute('value'))!)
  await novaUnidade.getByRole('button', { name: 'Adicionar unidade' }).click()
  // no organograma, a Banda jovem fica abaixo de Música (profundidade 3)
  const banda = organograma.getByTestId('organograma-linha').filter({ hasText: 'Banda jovem' })
  await expect(banda).toHaveAttribute('data-profundidade', '3')
  await expect(banda).toContainText('Equipe')

  // ciclo é recusado: Culto não pode ir para baixo de Música
  await unidade(page, 'Culto').getByRole('button', { name: 'Editar unidade Culto' }).click()
  const acima = unidade(page, 'Culto').getByLabel('Unidade acima')
  await expect(acima.locator('option', { hasText: 'Música' })).toHaveCount(0)
  await expect(acima.locator('option', { hasText: 'Acolhimento' })).toHaveCount(1)
  await unidade(page, 'Culto').getByRole('button', { name: 'Cancelar' }).click()

  // unidade com ministério abaixo não é excluída
  await unidade(page, 'Música').getByRole('button', { name: 'Excluir unidade Música' }).click()
  // pede confirmação antes de tentar
  await expect(page.getByRole('alert')).toHaveCount(0)
  await unidade(page, 'Música').getByRole('button', { name: 'Confirmar exclusão' }).click()
  await expect(page.getByRole('alert')).toContainText('tem unidades ou ministérios abaixo dela')
  // a lista de unidades mostra o recuo da árvore
  await expect(unidade(page, 'Música')).toHaveAttribute('data-profundidade', '2')
  await expect(unidade(page, 'Banda jovem')).toHaveAttribute('data-profundidade', '3')

  // excluir nível pede confirmação; Cancelar não apaga
  await page.getByRole('button', { name: 'Excluir nível Equipe' }).click()
  await page.getByRole('region', { name: 'Níveis' }).getByRole('button', { name: 'Cancelar' }).click()
  await expect(page.getByRole('button', { name: 'Editar nível Equipe' })).toBeVisible()

  // ---- função no ministério ----
  await config(page).getByRole('link', { name: 'Ministérios', exact: true }).click()
  const funcoesLouvor = page.getByRole('group', { name: 'Funções de Louvor' })
  await funcoesLouvor.getByLabel('Nova função de Louvor').fill('Violão')
  await funcoesLouvor.getByRole('button', { name: 'Adicionar função a Louvor' }).click()
  await expect(funcoesLouvor.getByRole('button', { name: 'Excluir função Violão' })).toBeVisible()

  // ---- tipos ----
  await config(page).getByRole('link', { name: 'Tipos', exact: true }).click()
  const tipoEvento = page.getByRole('form', { name: 'Adicionar tipo de evento' })
  await tipoEvento.getByLabel('Nome do tipo de evento').fill('Vigília')
  await tipoEvento.getByRole('button', { name: 'Adicionar tipo de evento' }).click()
  await expect(page.getByRole('region', { name: 'Tipos de evento' }).getByText('Vigília', { exact: true })).toBeVisible()
  const tipoEscala = page.getByRole('form', { name: 'Adicionar tipo de escala' })
  await tipoEscala.getByLabel('Nome do tipo de escala').fill('Plantão')
  await tipoEscala.getByRole('button', { name: 'Adicionar tipo de escala' }).click()
  await expect(page.getByRole('region', { name: 'Tipos de escala' }).getByText('Plantão', { exact: true })).toBeVisible()

  // ---- escala com tipo de evento, tipo de escala e função ----
  await menu(page).getByRole('link', { name: 'Escalas', exact: true }).click()
  const form = page.getByRole('form', { name: 'Nova escala' })
  const lista = (nome: string) => form.getByRole('combobox', { name: nome, exact: true })
  await lista('Evento').selectOption({ label: 'Novo evento' })
  await form.getByRole('textbox', { name: 'Nome do novo evento' }).fill('Vigília de oração')
  await lista('Tipo de evento').selectOption({ label: 'Vigília' })
  await lista('Local').selectOption({ label: 'Templo principal' })
  await form.getByRole('textbox', { name: 'Data', exact: true }).fill(daquiA10Dias())
  await form.getByRole('textbox', { name: 'Início', exact: true }).fill('19:00')
  await form.getByRole('textbox', { name: 'Fim', exact: true }).fill('21:00')
  await lista('Ministério').selectOption({ label: 'Louvor' })
  await lista('Tipo de escala').selectOption({ label: 'Plantão' })
  await form.getByRole('checkbox', { name: 'Diego Rocha', exact: true }).check()
  await lista('Função de Diego Rocha').selectOption({ label: 'Violão' })
  await form.getByRole('button', { name: 'Criar escala' }).click()
  await expect(page.getByRole('status')).toContainText('Escala criada com 1 item')
  const ocorrencia = page.getByTestId('ocorrencia').filter({ hasText: 'Vigília de oração' })
  await expect(ocorrencia).toContainText('Diego Rocha')
  await expect(ocorrencia).toContainText('Função: Violão')

  // as ações ficam no Registro
  await abrirConfig(page, 'Registro')
  await expect(page.getByRole('row').filter({ hasText: 'Função criada' })).toContainText('Violão')
  await expect(page.getByRole('row').filter({ hasText: 'Unidade criada' })).toContainText('Banda jovem')

  // ---- o voluntário vê a função no cartão ----
  await page.getByLabel('Perfil de demonstração').selectOption('voluntario')
  await expect(page.getByRole('heading', { name: 'Início', exact: true })).toBeVisible()
  const cartao = page.getByTestId('minha-escala').filter({ hasText: 'Vigília de oração' })
  await expect(cartao.getByTestId('minha-funcao')).toHaveText('Função: Violão')
})

test('quem lidera uma unidade passa a escalar nos ministérios abaixo dela, e não nos do lado', async ({ page }) => {
  await page.goto('/?demo=1')
  await abrirConfig(page, 'Estrutura')
  const culto = unidade(page, 'Culto')
  await culto.getByLabel('Novo líder de Culto').selectOption({ label: 'Bruno Lima' })
  await culto.getByRole('button', { name: 'Adicionar líder a Culto' }).click()
  await expect(page.getByRole('region', { name: 'Organograma' }).getByTestId('organograma-linha').filter({ hasText: 'Culto' }).first()).toContainText('Líderes: Bruno Lima')

  await page.getByLabel('Perfil de demonstração').selectOption('lider')
  await menu(page).getByRole('link', { name: 'Escalas', exact: true }).click()
  const ministerios = page.getByRole('form', { name: 'Nova escala' }).getByRole('combobox', { name: 'Ministério', exact: true }).locator('option')
  await expect(ministerios).toHaveText(['Louvor', 'Mídia'])
})

test('voluntário com perfil errado não entra como líder de unidade', async ({ page }) => {
  await page.goto('/?demo=1')
  await abrirConfig(page, 'Estrutura')
  // só líderes e administradores ativos aparecem na escolha
  const opcoes = unidade(page, 'Acolhimento').getByLabel('Novo líder de Acolhimento').locator('option')
  await expect(opcoes).toHaveText(['Escolha uma pessoa', 'Ana Souza', 'Bruno Lima'])
})

test('o administrador põe tipo num evento que já existe, na lista de eventos de Escalas', async ({ page }) => {
  await page.goto('/?demo=1')
  await menu(page).getByRole('link', { name: 'Escalas', exact: true }).click()
  const form = page.getByRole('form', { name: 'Nova escala' })
  const lista = (nome: string) => form.getByRole('combobox', { name: nome, exact: true })
  await lista('Evento').selectOption({ label: 'Novo evento' })
  await form.getByRole('textbox', { name: 'Nome do novo evento' }).fill('Culto da versão 1')
  await lista('Local').selectOption({ label: 'Templo principal' })
  await form.getByRole('textbox', { name: 'Data', exact: true }).fill(daquiA10Dias())
  await form.getByRole('textbox', { name: 'Início', exact: true }).fill('19:00')
  await form.getByRole('textbox', { name: 'Fim', exact: true }).fill('21:00')
  await form.getByRole('checkbox', { name: 'Diego Rocha', exact: true }).check()
  await form.getByRole('button', { name: 'Criar escala' }).click()
  await expect(page.getByRole('status')).toContainText('Escala criada')

  const tipo = page.getByRole('combobox', { name: 'Tipo de Culto da versão 1', exact: true })
  await expect(tipo).toHaveValue('')
  await tipo.selectOption({ label: 'Culto de domingo' })
  await expect(page.getByRole('combobox', { name: 'Tipo de Culto da versão 1', exact: true }).locator('option:checked')).toHaveText('Culto de domingo')
  await abrirConfig(page, 'Registro')
  await expect(page.getByRole('row').filter({ hasText: 'Tipo do evento alterado' })).toContainText('Culto da versão 1, Culto de domingo')

  // o líder não vê a escolha
  await page.getByLabel('Perfil de demonstração').selectOption('lider')
  await menu(page).getByRole('link', { name: 'Escalas', exact: true }).click()
  await expect(page.getByRole('combobox', { name: 'Tipo de Culto da versão 1' })).toHaveCount(0)
})

test('rebaixar quem lidera uma unidade tira a pessoa do organograma', async ({ page }) => {
  await page.goto('/?demo=1')
  await abrirConfig(page, 'Estrutura')
  const linhaMusica = () => page.getByRole('region', { name: 'Organograma' }).getByTestId('organograma-linha').filter({ hasText: 'Música' })
  await expect(linhaMusica()).toContainText('Líderes: Bruno Lima')

  await config(page).getByRole('link', { name: 'Pessoas', exact: true }).click()
  await page.getByRole('row').filter({ hasText: 'Bruno Lima' }).getByRole('button', { name: 'Editar' }).click()
  const edicao = page.locator('form').filter({ has: page.getByRole('heading', { name: 'Editar pessoa' }) })
  await edicao.getByRole('combobox').first().selectOption('voluntario')
  await page.getByRole('button', { name: 'Salvar pessoa' }).click()
  await expect(page.getByRole('row').filter({ hasText: 'Bruno Lima' })).toContainText('Voluntário')

  await config(page).getByRole('link', { name: 'Estrutura', exact: true }).click()
  await expect(linhaMusica()).toContainText('Sem líder')
  await expect(linhaMusica()).not.toContainText('Bruno Lima')
})
