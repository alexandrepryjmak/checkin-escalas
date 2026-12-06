# Check-in de Escalas Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** App web instalável, gratuito e para várias igrejas, em que o voluntário escalado confirma presença pela localização do celular no instante do toque, e a liderança acompanha a presença por evento.

**Architecture:** Telas em React servidas pelo Netlify. Supabase guarda os dados com segurança por linha (cada linha pertence a uma igreja) e faz o login Google. Toda gravação de check-in e check-out passa por uma Netlify Function que valida o usuário e decide a situação com as regras de `src/shared/`. Uma Netlify Scheduled Function roda a cada minuto e envia os avisos por Web Push.

**Tech Stack:** Vite, React 18, TypeScript, Vitest, Playwright, supabase-js v2, Supabase (PostgreSQL, Auth com Google, pgTAP), Netlify Functions e Scheduled Functions, `web-push`, `vite-plugin-pwa` (modo injectManifest), Leaflet com OpenStreetMap, SheetJS.

**Spec:** `docs/superpowers/specs/2026-12-05-checkin-escalas-design.md`

**Decisões posteriores à especificação (05/12/2026):** especificação aprovada pelo Alexandre. Nome do produto fica para depois e entra como configuração (`VITE_NOME_APP`, padrão "Check-in de Escalas"). Importação de pessoas por planilha entra na primeira versão.

## Antes de começar: ações do Alexandre

1. Projeto no Supabase. O plano gratuito permite 2 projetos ativos e a conta já tem 2 (reserva-espacos-ib-transforme e timer-pro-ao-vivo). Projetos pausados não contam. Escolher: nova organização gratuita em outra conta, pausar um projeto ou reaproveitar um existente. Região: sa-east-1.
2. Repositório no GitHub: `alexandrepryjmak/checkin-escalas`, branch `main`.
3. Site no Netlify ligado ao repositório.
4. Cliente OAuth no Google Cloud (tipo aplicativo web), com a URL de retorno do Supabase. Informar ID e segredo no painel do Supabase, em Authentication, Providers, Google.
5. Variáveis de ambiente no Netlify: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `VITE_VAPID_PUBLIC_KEY`, `VITE_NOME_APP`.

## Global Constraints

- Custo zero: só planos gratuitos do Supabase e do Netlify. Nenhuma dependência paga.
- Localização coletada apenas no instante do toque do voluntário. Nenhuma leitura em segundo plano, nenhum `watchPosition` fora da tela de check-in aberta.
- Coordenadas exatas gravadas só quando o resultado é "fora do local". Dentro do raio grava-se resultado, hora e distância arredondada em metros.
- Toda tabela de dados de igreja tem `igreja_id` e política de segurança por linha. O cliente nunca grava em `registros`.
- Dono da plataforma lê só contagens. Sem acesso a pessoas, itens de escala e registros.
- Permissões conferidas no servidor em cada ação.
- Sem dados reais no código, nos testes ou na demonstração. Nomes de teste inventados.
- Chave de serviço e chave privada VAPID só em variáveis de ambiente.
- Textos da interface em português do Brasil, sem travessão e sem emoji. Nome da igreja piloto: "Transforme".
- Padrões das regras: aviso 10 min antes do início, janela abre 30 min antes, tolerância 15 min, janela fecha 60 min depois do início, aviso de check-out no horário de fim, raio 100 m, guarda 12 meses, local exato visível para administrador e líder do ministério.
- Situações de entrada: `aguardando`, `presente`, `atrasado`, `fora_do_local`, `sem_resposta`. Situações de saída: `aguardando`, `confirmada`, `encerrada_antes`, `nao_confirmada`.
- Perfis: `admin`, `lider`, `consulta`, `voluntario`, mais o dono da plataforma (tabela própria).
- Publicação por pull request, com print da tela em modo demonstração.
- Banco compartilhado: o app usa o projeto Supabase `timer-pro-ao-vivo`, que já tem outros apps. Todas as tabelas, tipos, funções e visões ficam no schema `checkin` (nunca em `public`). O cliente supabase-js é criado com `db: { schema: 'checkin' }`. Testes pgTAP rodam com `supabase test db` em banco local.

## Review Focus

1. Leitura de GPS imprecisa (precisão pior que o raio). Esperado: quem está no local não é marcado como fora. Regra: dentro do raio se `distancia - min(precisao, 150) <= raio`. Teste na Task 3.
2. Dois toques seguidos ou toque em dois aparelhos. Esperado: um único check-in, sem trocar "presente" por "atrasado". Teste na Task 7.
3. Fuso horário e virada de dia (escala que começa 23h30 e termina 0h30). Esperado: janela e avisos no horário local da igreja. Teste na Task 3 e na Task 8.
4. E-mail Google com maiúsculas ou espaços diferente do cadastrado. Esperado: a pessoa entra. Comparação sempre em minúsculas e sem espaços. Teste na Task 2 e na Task 4.
5. Rotina de avisos atrasada, repetida ou com inscrição vencida. Esperado: cada aviso sai uma vez, inscrição inválida é removida e não derruba o lote. Teste na Task 8.

---

## Estrutura de arquivos

```
supabase/migrations/0001_esquema.sql        tabelas, tipos, índices
supabase/migrations/0002_seguranca.sql      funções auxiliares e políticas
supabase/migrations/0003_funcoes.sql        vincular_pessoa, numeros_gerais, limpar_registros
supabase/tests/*.test.sql                   pgTAP
src/shared/tipos.ts                         tipos comuns
src/shared/regras.ts                        padrões e validação das regras
src/shared/geo.ts                           distância e teste de raio
src/shared/janela.ts                        janela de check-in e horários de aviso
src/shared/checkin.ts                       decisão de entrada e saída
src/shared/escala.ts                        repetição semanal
src/shared/importador.ts                    leitura da planilha de pessoas
src/cliente/supabase.ts                     cliente e sessão
src/cliente/demo.ts                         dados inventados do modo demonstração
src/telas/voluntario/*                      Início, Histórico, Perfil, Termo
src/telas/gestao/*                          Painel do evento, Escalas, Relatório
src/telas/config/*                          Locais, Ministérios, Pessoas, Regras, Guarda, Registro
src/telas/dono/*                            Igrejas, Números gerais
src/sw.ts                                   service worker: push e clique no aviso
netlify/functions/checkin.ts                registra entrada e saída
netlify/functions/enviar-avisos.ts          agendada, a cada minuto
netlify/functions/limpar-registros.ts       agendada, diária
netlify/functions/_auth.ts                  valida o token e carrega o vínculo
tests/*.test.ts                             Vitest
e2e/*.spec.ts                               Playwright em modo demonstração
```

---

### Task 1: Fundação do projeto

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `netlify.toml`, `index.html`, `src/main.tsx`, `src/App.tsx`, `src/cliente/supabase.ts`, `src/cliente/demo.ts`, `tests/relogio.ts`, `e2e/demo.spec.ts`, `README.md`, `.github/workflows/testes.yml`

**Interfaces:**
- Produces: `criarCliente(): SupabaseClient` em `src/cliente/supabase.ts`. `MODO_DEMO: boolean` (verdadeiro quando `VITE_SUPABASE_URL` está vazio ou a URL tem `?demo=1`). `agoraFixo(): Date` em `tests/relogio.ts`, fixo em `2026-12-06T22:00:00Z` (19h de um domingo em America/Sao_Paulo).

- [ ] **Step 1:** Criar o projeto Vite com React 18 e TypeScript, Vitest, Playwright e as dependências do Tech Stack.
- [ ] **Step 2:** Escrever `e2e/demo.spec.ts`: abre `/?demo=1` e espera o texto `Check-in de Escalas` e o selo `Demonstração`.
- [ ] **Step 3:** Rodar `npx playwright test`. Esperado: falha.
- [ ] **Step 4:** Implementar `App.tsx` com o topo, o selo de demonstração e a troca de perfil do modo demonstração.
- [ ] **Step 5:** Rodar `npm test` e `npx playwright test`. Esperado: passa.
- [ ] **Step 6:** Conferir na documentação atual do Netlify o limite gratuito de funções agendadas e de invocações por mês (a rotina de avisos gera cerca de 43.200 invocações por mês). Registrar o resultado no `README.md`. Se não couber, a Task 8 usa `pg_cron` com `pg_net` chamando a função.
- [ ] **Step 7:** Commit `chore: base do projeto`.

### Task 2: Banco de dados e segurança por linha

**Files:**
- Create: `supabase/migrations/0001_esquema.sql`, `supabase/migrations/0002_seguranca.sql`, `supabase/tests/isolamento.test.sql`, `supabase/tests/perfis.test.sql`

**Interfaces:**
- Produces, tabelas (todas com `id uuid`, `criado_em`):
  - `igrejas(nome, cidade, fuso text, ativa bool)`
  - `donos_plataforma(email text)`
  - `vinculos(igreja_id, nome, email text, perfil perfil_igreja, ativo bool, usuario_id uuid null)`, único por `(igreja_id, lower(email))`
  - `ministerios(igreja_id, nome)` e `vinculo_ministerios(vinculo_id, ministerio_id)`
  - `locais(igreja_id, nome, endereco, lat, lng, raio_m int default 100)`
  - `regras_igreja(igreja_id pk, aviso_min int, abre_min int, tolerancia_min int, fecha_min int, raio_padrao_m int, guarda_meses int, local_exato_para text[])`
  - `eventos(igreja_id, nome, repete_semanal bool)`
  - `itens_escala(igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio timestamptz, fim timestamptz, entrada situacao_entrada, saida situacao_saida, aviso_entrada_em timestamptz null, aviso_saida_em timestamptz null)`
  - `registros(igreja_id, item_id, tipo text, situacao text, em timestamptz, distancia_m int, lat double precision null, lng double precision null, precisao_m int null)`
  - `inscricoes_push(usuario_id, endpoint text unique, chaves jsonb)`
  - `aceites_termo(usuario_id, igreja_id, versao text, aceito_em, revogado_em null)`
  - `log_acoes(igreja_id, usuario_id, acao text, alvo text, em)`
- Produces, funções SQL: `sou_dono() returns bool`, `meu_perfil(p_igreja uuid) returns perfil_igreja`, `lidero(p_ministerio uuid) returns bool`, `pode_ver_local_exato(p_item uuid) returns bool`.
- Produces, visão: `registros_visiveis` que devolve `lat` e `lng` nulos quando `pode_ver_local_exato` é falso.

- [ ] **Step 1:** Escrever `isolamento.test.sql` (pgTAP) com duas igrejas e um usuário de cada perfil. Asserções: admin da igreja A lê 0 linhas de `vinculos`, `itens_escala`, `registros` e `locais` da igreja B. Dono da plataforma lê 0 linhas de `vinculos`, `itens_escala` e `registros`. Usuário autenticado sem vínculo lê 0 linhas de tudo. `insert` direto em `registros` falha para todos os perfis.
- [ ] **Step 2:** Escrever `perfis.test.sql`. Asserções: líder lê itens só dos ministérios que lidera. Voluntário lê só os próprios itens. Consulta lê itens da igreja e recebe `lat` nulo em `registros_visiveis`. Líder do ministério recebe `lat` preenchido para registro `fora_do_local`. Vínculo com e-mail `Ana.Souza@Gmail.com ` é encontrado por `ana.souza@gmail.com`.
- [ ] **Step 3:** Rodar `supabase test db`. Esperado: falha.
- [ ] **Step 4:** Escrever as migrações. Políticas com as funções auxiliares em `security definer`. Nenhuma política de `insert`, `update` ou `delete` em `registros`.
- [ ] **Step 5:** Rodar `supabase test db`. Esperado: passa.
- [ ] **Step 6:** Commit `feat: esquema e segurança por linha`.

### Task 3: Regras de domínio

**Files:**
- Create: `src/shared/tipos.ts`, `src/shared/regras.ts`, `src/shared/geo.ts`, `src/shared/janela.ts`, `src/shared/checkin.ts`
- Test: `tests/geo.test.ts`, `tests/janela.test.ts`, `tests/checkin.test.ts`

**Interfaces:**
- Produces:

```ts
type Regras = { avisoMin: number; abreMin: number; toleranciaMin: number; fechaMin: number;
  raioPadraoM: number; guardaMeses: number; localExatoPara: ('admin' | 'lider')[] }
const REGRAS_PADRAO: Regras  // 10, 30, 15, 60, 100, 12, ['admin','lider']
function validarRegras(r: Regras): string[]  // lista de erros, vazia se válido
function distanciaMetros(a: Ponto, b: Ponto): number
function dentroDoRaio(distanciaM: number, precisaoM: number, raioM: number): boolean
function janela(inicio: Date, fim: Date, r: Regras): { abre: Date; limiteAtraso: Date; fecha: Date; avisoEntrada: Date; avisoSaida: Date }
function avaliarEntrada(e: { agora: Date; inicio: Date; fim: Date; regras: Regras; local: Ponto & { raioM: number };
  leitura: Ponto & { precisaoM: number }; atual: SituacaoEntrada }):
  { situacao: SituacaoEntrada; distanciaM: number; guardarCoordenadas: boolean } | { erro: 'fora_da_janela' | 'ja_registrado' }
function avaliarSaida(e: { agora: Date; fim: Date; entrada: SituacaoEntrada; atual: SituacaoSaida }):
  { situacao: 'confirmada' | 'encerrada_antes' } | { erro: 'sem_entrada' | 'ja_registrado' }
```

- [ ] **Step 1:** Escrever os testes:

```ts
// geo
expect(distanciaMetros({lat:-26.2433,lng:-48.6384},{lat:-26.2433,lng:-48.6384})).toBe(0)
expect(distanciaMetros({lat:0,lng:0},{lat:0,lng:0.001})).toBeCloseTo(111.2, 0)
expect(dentroDoRaio(90, 10, 100)).toBe(true)
expect(dentroDoRaio(130, 50, 100)).toBe(true)     // precisão ruim, a favor do voluntário
expect(dentroDoRaio(400, 2000, 100)).toBe(false)  // precisão limitada a 150
// janela, início 19h00 e fim 21h00 locais
expect(j.abre).toEqual(h('18:30')); expect(j.avisoEntrada).toEqual(h('18:50'))
expect(j.limiteAtraso).toEqual(h('19:15')); expect(j.fecha).toEqual(h('20:00')); expect(j.avisoSaida).toEqual(h('21:00'))
// janela que cruza a meia-noite: início 23h30, fecha 0h30 do dia seguinte
// entrada
18:29 -> { erro: 'fora_da_janela' }
18:41 no raio -> presente, guardarCoordenadas false
19:16 no raio -> atrasado
18:55 a 2 km -> fora_do_local, guardarCoordenadas true
fora_do_local e nova leitura no raio às 19:05 -> presente
atual presente -> { erro: 'ja_registrado' }
20:01 -> { erro: 'fora_da_janela' }
// saída
entrada aguardando -> { erro: 'sem_entrada' }
20:30 -> encerrada_antes ; 21:02 -> confirmada ; atual confirmada -> { erro: 'ja_registrado' }
validarRegras({...REGRAS_PADRAO, fechaMin: 10}) contém erro (fecha antes da tolerância)
```

- [ ] **Step 2:** Rodar `npm test`. Esperado: falha.
- [ ] **Step 3:** Implementar. `distanciaMetros` usa haversine com raio da Terra de 6.371.000 m. `dentroDoRaio` é `distanciaM - Math.min(precisaoM, 150) <= raioM`. Todas as contas de horário em UTC a partir de `Date`.
- [ ] **Step 4:** Rodar `npm test`. Esperado: passa.
- [ ] **Step 5:** Commit `feat: regras de check-in`.

### Task 4: Login Google, vínculo por e-mail, perfis e termo

**Files:**
- Create: `supabase/migrations/0003_funcoes.sql` (função `vincular_pessoa`), `src/cliente/sessao.ts`, `src/telas/Entrar.tsx`, `src/telas/voluntario/Termo.tsx`, `src/telas/SemAcesso.tsx`
- Modify: `src/App.tsx`
- Test: `supabase/tests/vinculo.test.sql`, `e2e/perfis.spec.ts`

**Interfaces:**
- Produces: `vincular_pessoa() returns setof vinculos` (liga `usuario_id` a todo vínculo ativo cujo e-mail, em minúsculas e sem espaços, é o do usuário autenticado, e devolve os vínculos). `usarSessao(): { usuario, vinculos: Vinculo[], vinculoAtivo, trocarIgreja(id), dono: boolean, sair() }`. `VERSAO_TERMO = '2026-12-v1'`.

- [ ] **Step 1:** Escrever `vinculo.test.sql`: e-mail cadastrado com maiúsculas é vinculado. Vínculo inativo não é vinculado. Usuário em duas igrejas recebe dois vínculos. E-mail não cadastrado recebe zero.
- [ ] **Step 2:** Escrever `e2e/perfis.spec.ts` em modo demonstração: cada perfil vê o próprio menu (voluntário: Início, Histórico, Perfil. Líder: Painel, Escalas, Relatório. Consulta: Painel, Relatório. Admin: os do líder e Configurações. Dono: Igrejas, Números). Voluntário sem aceite vê a tela do termo e o botão de check-in fica indisponível.
- [ ] **Step 3:** Rodar os dois. Esperado: falha.
- [ ] **Step 4:** Implementar login com `signInWithOAuth({ provider: 'google' })`, chamada de `vincular_pessoa` depois do login, seletor de igreja quando há mais de um vínculo, tela "Seu e-mail ainda não foi cadastrado" quando não há vínculo, termo com aceite gravado em `aceites_termo`.
- [ ] **Step 5:** Rodar os testes. Esperado: passa.
- [ ] **Step 6:** Commit `feat: login e perfis`.

O texto do termo entra como rascunho marcado "em validação jurídica". O conteúdo final é decisão em aberto da especificação.

### Task 5: Configurações do administrador

**Files:**
- Create: `src/telas/config/Locais.tsx`, `Ministerios.tsx`, `Pessoas.tsx`, `Regras.tsx`, `Guarda.tsx`, `Registro.tsx`, `src/shared/importador.ts`, `src/cliente/log.ts`
- Test: `tests/importador.test.ts`, `e2e/config.spec.ts`

**Interfaces:**
- Consumes: `validarRegras`, `REGRAS_PADRAO`.
- Produces: `lerPlanilhaPessoas(arquivo: ArrayBuffer): { validas: { nome: string; email: string; ministerio: string }[]; erros: { linha: number; motivo: string }[] }`. `registrarAcao(acao: string, alvo: string): Promise<void>`.

- [ ] **Step 1:** Escrever `importador.test.ts`: cabeçalhos `Nome`, `E-mail`, `Ministério` aceitos com ou sem acento e em qualquer caixa. E-mail é normalizado para minúsculas e sem espaços. Linha sem e-mail ou com e-mail inválido vai para `erros` com o número da linha. E-mail repetido na planilha vira um erro "repetido". Planilha vazia devolve listas vazias.
- [ ] **Step 2:** Escrever `e2e/config.spec.ts`: admin cria local clicando no mapa e define raio. Cadastra pessoa com perfil e ministérios. Importa planilha e vê a prévia com válidas e erros antes de gravar. Altera a tolerância para 20 e salva. Valor inválido mostra o erro de `validarRegras`. Desativar pessoa mantém o histórico. Registro lista as ações.
- [ ] **Step 3:** Rodar. Esperado: falha.
- [ ] **Step 4:** Implementar as seis telas. Locais com Leaflet e círculo do raio. Pessoas no formato do orçamento: nome, e-mail Google, perfil, ministérios, ativo. Importação cria ministérios que não existem só depois da confirmação na prévia.
- [ ] **Step 5:** Rodar. Esperado: passa.
- [ ] **Step 6:** Commit `feat: configurações da igreja`.

### Task 6: Escalas

**Files:**
- Create: `src/shared/escala.ts`, `src/telas/gestao/Escalas.tsx`
- Test: `tests/escala.test.ts`, `e2e/escalas.spec.ts`

**Interfaces:**
- Produces: `gerarRepeticoes(base: { inicio: Date; fim: Date }, fuso: string, semanas: number): { inicio: Date; fim: Date }[]` (mesmo horário local a cada 7 dias, respeitando o fuso da igreja).

- [ ] **Step 1:** Testes: 4 semanas a partir de domingo 19h geram 4 datas às 19h locais. Em fuso com mudança de horário (`America/New_York`, base em 01/03/2026) a hora local continua 19h. `semanas` 0 devolve lista vazia.
- [ ] **Step 2:** E2E: líder cria evento "Culto de domingo, 19h", escolhe local, horários e pessoas do próprio ministério, marca repetir por 4 semanas e vê 4 ocorrências. Líder não vê ministério que não lidera. A mesma pessoa pode ter dois itens no mesmo dia em locais diferentes. Fim antes do início é recusado.
- [ ] **Step 3:** Rodar, ver falhar, implementar, ver passar.
- [ ] **Step 4:** Commit `feat: escalas`.

### Task 7: Check-in e check-out do voluntário

**Files:**
- Create: `netlify/functions/_auth.ts`, `netlify/functions/checkin.ts`, `src/telas/voluntario/Inicio.tsx`, `Historico.tsx`, `Perfil.tsx`, `src/cliente/localizacao.ts`
- Test: `tests/funcao-checkin.test.ts`, `e2e/checkin.spec.ts`

**Interfaces:**
- Consumes: `avaliarEntrada`, `avaliarSaida`, `janela`.
- Produces: `POST /.netlify/functions/checkin` com corpo `{ itemId: string; tipo: 'entrada' | 'saida'; lat?: number; lng?: number; precisaoM?: number }`. Resposta `200 { situacao, distanciaM? }` ou `4xx { erro }` com `nao_autenticado`, `sem_termo`, `item_de_outra_pessoa`, `fora_da_janela`, `ja_registrado`, `sem_entrada`, `leitura_invalida`. `lerLocalizacao(): Promise<{ lat; lng; precisaoM }>` com `getCurrentPosition`, alta precisão, limite de 15 s.
- Produces: `autenticar(req): Promise<{ usuarioId; vinculos }>`.

- [ ] **Step 1:** Testes da função com banco simulado em memória: item de outro voluntário devolve 403. Sem aceite do termo ou com termo revogado devolve `sem_termo`. Entrada no raio grava `registros` sem `lat` e `lng`. Entrada a 2 km grava com `lat` e `lng` e situação `fora_do_local`. Duas chamadas iguais em paralelo gravam um registro e a segunda devolve `ja_registrado`. Presente às 18h41 seguido de novo toque às 19h20 continua presente. Latitude 200 devolve `leitura_invalida`. Saída sem entrada devolve `sem_entrada`.
- [ ] **Step 2:** E2E com localização simulada do Playwright: botão "Fazer check-in" aparece só dentro da janela. No raio mostra "Presença confirmada". Fora do raio mostra "Você está fora do local. Tente de novo ao chegar." Permissão negada mostra as instruções de liberação. "Encerrar" antes do fim grava `encerrada_antes`. Revogar o consentimento em Perfil bloqueia novo check-in.
- [ ] **Step 3:** Rodar. Esperado: falha.
- [ ] **Step 4:** Implementar. A função usa a chave de serviço, atualiza `itens_escala` com condição sobre a situação atual (`update ... where entrada in ('aguardando','fora_do_local')`) e só grava o registro se a atualização afetou uma linha. Tela Início lista as próximas escalas com o estado de cada janela.
- [ ] **Step 5:** Rodar. Esperado: passa.
- [ ] **Step 6:** Commit `feat: check-in e check-out`.

### Task 8: Avisos no celular

**Files:**
- Create: `src/sw.ts`, `src/cliente/avisos.ts`, `src/telas/voluntario/Instalar.tsx`, `netlify/functions/enviar-avisos.ts`, `public/manifest.webmanifest`, ícones
- Modify: `vite.config.ts` (vite-plugin-pwa, `injectManifest`), `netlify.toml` (agenda `* * * * *`)
- Test: `tests/enviar-avisos.test.ts`

**Interfaces:**
- Consumes: `janela`.
- Produces: `ativarAvisos(): Promise<'ativo' | 'negado' | 'instalar_primeiro'>` (grava em `inscricoes_push`). `selecionarAvisos(agora: Date, itens, regrasPorIgreja): { itemId; tipo: 'entrada' | 'saida' }[]`. Carga do aviso: `{ titulo, corpo, url: '/?item=<id>&acao=<tipo>' }`.

- [ ] **Step 1:** Testes: às 18h50 o item das 19h entra na seleção de entrada. Item com `aviso_entrada_em` preenchido não entra de novo. Rotina que pulou de 18h49 para 18h53 ainda envia o aviso das 18h50. Aviso de entrada não sai depois do fechamento da janela. Aviso de saída só sai para quem tem entrada `presente` ou `atrasado`. Igreja com aviso de 20 min envia às 18h40. Envio com resposta 404 ou 410 remove a inscrição e os demais avisos do lote saem. Evento 23h30 a 0h30 recebe aviso de saída à 0h30 do dia seguinte. No fechamento da janela, item ainda `aguardando` passa a `sem_resposta`. No fim mais 60 min, saída `aguardando` com entrada registrada passa a `nao_confirmada`.
- [ ] **Step 2:** Rodar. Esperado: falha.
- [ ] **Step 3:** Implementar `selecionarAvisos` e a função agendada. A função marca `aviso_entrada_em` com `update ... where aviso_entrada_em is null returning` antes de enviar, para não repetir.
- [ ] **Step 4:** Implementar `src/sw.ts`: evento `push` mostra a notificação. `notificationclick` abre ou foca a URL da carga. Tela Instalar: no iPhone fora do modo instalado, mostrar o passo a passo "Compartilhar, Adicionar à Tela de Início" antes de pedir a permissão.
- [ ] **Step 5:** Rodar `npm test`. Esperado: passa.
- [ ] **Step 6:** Commit `feat: avisos`.

### Task 9: Painéis de presença e relatório

**Files:**
- Create: `src/telas/gestao/PainelEvento.tsx`, `Relatorio.tsx`, `src/shared/resumo.ts`
- Test: `tests/resumo.test.ts`, `e2e/painel.spec.ts`

**Interfaces:**
- Produces: `resumir(itens): { presentes; atrasados; foraDoLocal; semResposta; aguardando }`. `presencaPorPessoa(itens, de: Date, ate: Date): { vinculoId; nome; escalas; presentes; atrasados; faltas }[]` (falta é `sem_resposta` ou `fora_do_local` no fechamento).

- [ ] **Step 1:** Testes de `resumir` e `presencaPorPessoa` com 6 itens inventados cobrindo todas as situações.
- [ ] **Step 2:** E2E: painel no formato do esboço da especificação, agrupado por ministério, com contadores no topo. Líder vê "ver no mapa" em quem está fora do local. Consulta não vê o link nem coordenadas. Painel atualiza sem recarregar quando um check-in chega (assinatura em tempo real de `itens_escala`). Relatório filtra por período, ministério e pessoa e exporta em Excel.
- [ ] **Step 3:** Rodar, ver falhar, implementar com leitura por `registros_visiveis`, ver passar.
- [ ] **Step 4:** Commit `feat: painéis de presença`.

### Task 10: Dono da plataforma

**Files:**
- Create: `src/telas/dono/Igrejas.tsx`, `Numeros.tsx`
- Modify: `supabase/migrations/0003_funcoes.sql` (funções `criar_igreja`, `numeros_gerais`)
- Test: `supabase/tests/dono.test.sql`

**Interfaces:**
- Produces: `criar_igreja(p_nome text, p_cidade text, p_fuso text, p_email_admin text) returns uuid` (só dono. Cria a igreja, as regras padrão e o vínculo de admin). `numeros_gerais() returns table(igreja text, pessoas int, escalas_30d int, checkins_30d int)` (só dono, só contagens).

- [ ] **Step 1:** Testes pgTAP: não dono recebe erro nas duas funções. `criar_igreja` cria uma linha em `regras_igreja` com os padrões e um vínculo `admin`. `numeros_gerais` devolve contagens e nenhuma coluna de nome de pessoa. Fuso inválido é recusado.
- [ ] **Step 2:** Rodar, ver falhar, implementar funções e telas, ver passar.
- [ ] **Step 3:** Commit `feat: gestão de igrejas`.

### Task 11: Guarda de dados

**Files:**
- Create: `netlify/functions/limpar-registros.ts`
- Modify: `supabase/migrations/0003_funcoes.sql` (função `limpar_registros`), `netlify.toml` (agenda diária `0 6 * * *`)
- Test: `supabase/tests/guarda.test.sql`

**Interfaces:**
- Produces: `limpar_registros() returns int` (apaga `registros` e `itens_escala` com `fim` anterior a `now() - guarda_meses` de cada igreja e devolve o total apagado).

- [ ] **Step 1:** Testes: igreja com guarda de 12 meses perde o item de 13 meses e mantém o de 11. Igreja com guarda de 6 meses perde o de 7. Revogar o termo não apaga o histórico dentro do prazo.
- [ ] **Step 2:** Rodar, ver falhar, implementar, ver passar.
- [ ] **Step 3:** Commit `feat: guarda de dados`.

### Task 12: Publicação e piloto na Transforme

**Files:**
- Modify: `README.md` (uma seção por recurso, como no orçamento)
- Create: `docs/roteiro-piloto.md`

- [ ] **Step 1:** Aplicar as migrações no projeto Supabase de produção e inserir o e-mail do Alexandre em `donos_plataforma`.
- [ ] **Step 2:** Abrir o pull request com prints do modo demonstração de cada perfil.
- [ ] **Step 3:** Escrever `docs/roteiro-piloto.md` com a conferência em aparelho real, que os testes automáticos não cobrem: instalar no Android e no iPhone, receber o aviso com o app fechado, tocar e confirmar no raio, tocar fora do raio, negar a localização, check-out pelo aviso, painel do líder atualizando.
- [ ] **Step 4:** Alexandre cria a igreja Transforme, cadastra um local, um ministério e três pessoas de teste, e executa o roteiro.
- [ ] **Step 5:** Registrar o resultado e as pendências em `claude/checkin-escalas-estado.md` no projeto.

---

## Ordem e dependências

Tasks 1, 2 e 3 são a base. A 4 depende da 2. A 5 e a 6 dependem da 4. A 7 depende de 3, 4 e 6. A 8 depende da 7. A 9 depende da 7. A 10 e a 11 dependem da 2. A 12 fecha.

O piloto pode começar depois da Task 9. As Tasks 10 e 11 precisam estar prontas antes da entrada da segunda igreja.
