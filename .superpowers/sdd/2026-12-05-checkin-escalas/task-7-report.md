# Task 7: Check-in e check-out do voluntário, relatório

Status: DONE_WITH_CONCERNS (as ressalvas são pequenas e estão listadas no fim)

## Commits (branch construcao-v1, sem push)

- 8ee6aff feat: gravação atômica de check-in e check-out no banco
- a8bc0c4 feat: função de check-in e check-out no servidor
- e671fd3 feat: check-in e check-out

## O que foi implementado

### Banco (0006_checkin.sql)
- `checkin.registrar_entrada(p_item, p_situacao, p_em, p_distancia_m, p_lat, p_lng, p_precisao_m) returns boolean`: `update itens_escala set entrada = p_situacao where id = p_item and entrada in ('aguardando','fora_do_local') returning igreja_id`. Só se uma linha mudou, insere o registro (tipo 'entrada'). Recusa com 22023 situação fora de presente/atrasado/fora_do_local, coordenadas ou precisão com presente/atrasado, e fora_do_local sem lat/lng.
- `checkin.registrar_saida(p_item, p_situacao, p_em) returns boolean`: mesmo padrão com `saida = 'aguardando' and entrada in ('presente','atrasado')`; registro sem coordenadas; recusa situação fora de confirmada/encerrada_antes.
- SECURITY INVOKER, `search_path = checkin, pg_temp`, EXECUTE revogado de PUBLIC, anon e authenticated e concedido só à service_role. O gatilho `travar_presenca` (0002) deixa passar porque o `current_user` é service_role.

### Servidor
Decisão de local: a lógica ficou em `src/servidor/` em vez de `netlify/functions/_*.ts`. Motivo: o Netlify trata cada arquivo de topo em `netlify/functions` como função a publicar; `_auth.ts` e `_checkin.ts` virariam endpoints sem handler. Em `src/servidor/` o esbuild do Netlify embute os módulos na única função `checkin`.
- `netlify/functions/checkin.ts`: handler v2 (`export default async (req: Request) => Response`), fino: chama `tratarPedido` com `criarBancoSupabase()`, `autenticar` e `new Date()`. Falha inesperada vira 500 `{ erro: 'falha_interna' }` e loga só a mensagem.
- `src/servidor/auth.ts`: `autenticar(req)` lê `Authorization: Bearer`, valida com `auth.getUser(jwt)` num cliente criado com a chave anônima e devolve `{ usuarioId, email }`, ou lança `nao_autenticado`.
- `src/servidor/checkin.ts`: porta `Banco` (`carregarItem`, `carregarRegras`, `termoVigente`, `aplicarEntrada`, `aplicarSaida`), `registrarCheckin(banco, entrada)` e `tratarPedido(req, deps)` (405 para método diferente de POST, 401, JSON inválido ou corpo que não é objeto vira 400). O id do usuário vem só do token; `usuarioId` no corpo é ignorado (há teste).
- Ordem: 400 `leitura_invalida` (itemId não texto, vazio ou com mais de 100 caracteres; tipo desconhecido; na entrada: lat fora de -90..90, lng fora de -180..180, números não finitos ou ausentes, precisão negativa ou não finita; precisão limitada a 100000), 404 `item_inexistente`, 403 `item_de_outra_pessoa` (vínculo de outro usuário, vínculo inativo ou igreja inativa, sem dizer qual), 403 `sem_termo`, 409 vindo de `avaliarEntrada`/`avaliarSaida`, e 409 `ja_registrado` quando a gravação atômica devolve falso (perdeu a corrida). Sucesso: 200 `{ situacao, distanciaM }` na entrada e `{ situacao }` na saída.
- A saída ignora lat, lng e precisão enviados (nem valida, nem guarda).
- `src/servidor/bancoSupabase.ts`: cliente com `SUPABASE_SERVICE_ROLE_KEY` e `SUPABASE_URL` (ou `VITE_SUPABASE_URL`), `db: { schema: 'checkin' }`, sem sessão persistida. Item carregado com consultas simples por id (item, vínculo, igreja, local), regras com recuo para `REGRAS_PADRAO`, aceite por usuário + igreja + versão + `revogado_em is null`, gravação via `rpc('registrar_entrada' | 'registrar_saida')`. Id que não é UUID devolve nulo (404) em vez de erro 22P02.
- `src/servidor/bancoMemoria.ts`: mesma semântica condicional; a leitura devolve cópia (fica velha como no banco), a gravação confere e muda no mesmo passo síncrono, e recusa coordenadas com situação diferente de fora_do_local.
- `src/shared/checkinApi.ts`: contrato compartilhado (caminho, corpo, códigos, respostas, `ErroCheckin`).
- `npm run typecheck` = `tsc --noEmit`; o `tsconfig.json` passou a incluir `netlify/`. Não foi preciso `@netlify/functions`.
- Conferência do empacotamento: `esbuild netlify/functions/checkin.ts --bundle --platform=node --format=esm` gerou o arquivo; executando o handler com variáveis falsas e sem token, respondeu `401 {"erro":"nao_autenticado"}`.

### Cliente
- `src/cliente/localizacao.ts`: `lerLocalizacao()` com uma chamada a `getCurrentPosition` (`enableHighAccuracy: true`, `timeout: 15000`, `maximumAge: 0`); rejeita com `ErroLocalizacao` de motivo `permissao_negada`, `indisponivel`, `tempo_esgotado` ou `sem_suporte`. Nenhum `watchPosition`.
- Porta `Dados` ganhou `lerAceiteTermo`, `listarMinhasEscalas(igrejaId, vinculoId, desde)` (devolve `{ fuso, regras, itens }`), `listarMeuHistorico(igrejaId, vinculoId, ate)`, `fazerCheckin(itemId, leitura)` e `fazerCheckout(itemId)`.
  - `dadosSupabase`: itens filtrados por `vinculo_id`, nomes de evento e local, horário do último registro de cada tipo (só colunas sem localização); check-in e check-out via `fetch('/.netlify/functions/checkin')` com o `access_token` da sessão; erro de rede vira `falha_rede`.
  - `dadosDemo`: os itens guardam `saida` e há `registros` em memória. `fazerCheckin`/`fazerCheckout` chamam o mesmo `registrarCheckin` do servidor sobre um `Banco` da demonstração, então o e2e exercita a decisão real.
- `src/shared/minhasEscalas.ts`: tipo `MinhaEscala`, `estadoDaEscala(item, regras, agora)` (antes, aberta, fora_do_local com janela aberta ou não, sem_resposta, presente/atrasado) e os rótulos.
- `Inicio.tsx`: lista as escalas que terminam até 6 horas atrás (para o check-out depois do fim), com evento, local, data e "HH:MM às HH:MM" no fuso da igreja e a linha de estado: "Check-in abre às HH:MM"; botão "Fazer check-in" (56 px, largura total, primário: o controle mais forte da tela); "Presença confirmada às HH:MM" ou "Presença confirmada com atraso às HH:MM"; "Você está fora do local. Tente de novo ao chegar." com o botão enquanto a janela está aberta; "Sem resposta"; "Encerrar" e depois "Saída confirmada às HH:MM" (com ", antes do fim da escala." quando é encerrada_antes). A tela reavalia as janelas a cada 15 s. O bloqueio do termo continua: sem aceite os botões ficam desabilitados e o termo aparece embaixo.
  - Link do aviso `?item=<id>&acao=entrada|saida`: rola até o item, foca e destaca (`data-destaque="true"`, contorno) o botão. A localização não é lida: a pessoa ainda toca. Para quem tem perfil de gestão, `/` com `item` na busca redireciona para `/minhas-escalas` mantendo a busca.
  - Erros de localização: `permissao_negada` mostra instruções para Android (Chrome) e iPhone (Safari); `tempo_esgotado` e `indisponivel` mostram "Não foi possível ler a localização. Tente de novo em um lugar aberto."; `sem_suporte` sugere Chrome ou Safari. Erros do servidor têm mensagem própria por código.
- `Historico.tsx`: itens que terminaram, do mais recente ao mais antigo, com entrada e saída (rótulo e hora). Sem mapa, sem coordenadas. Item terminado ainda "aguardando" aparece como "Sem resposta"; saída aguardando de quem entrou aparece como "Saída não registrada".
- `Perfil.tsx`: mantém o da Task 4 e acrescenta o estado da permissão de localização (Permissions API, em try/catch, sem ler a posição), versão e data do aceite, e "Revogar consentimento" com confirmação na própria tela ("Confirmar revogação" / "Cancelar").
- `Rotas.tsx`: `/historico` usa a tela nova (no menu do voluntário e na rota pessoal dos gestores).
- README: comandos `typecheck` e `test:db` e as variáveis das funções.

## Testes e resultados finais

- `npm test`: 16 arquivos, 156 testes, todos passaram (eram 101 antes da tarefa).
- `npm run test:db`: PASSOU, 278 asserções (eram 252; 26 novas em `checkin.test.sql`).
- `npm run typecheck` (`tsc --noEmit`, inclui `netlify/`): sem erros.
- `npm run build`: ok (o aviso de pedaço maior que 500 kB é o exceljs, já existia). Conferido que o bundle do cliente não contém `SERVICE_ROLE` nem `registrar_entrada`.
- Playwright completo (`PLAYWRIGHT_CHROME_PATH=/usr/bin/google-chrome npx playwright test`): 46 passaram (eram 38; 8 novos em `checkin.spec.ts`).

Cobertura pedida:
- `tests/funcao-checkin.test.ts` (41 testes): item de outro voluntário 403; vínculo inativo e igreja inativa com o mesmo 403; item inexistente 404; sem aceite, termo revogado, versão antiga e aceite de outra igreja dão `sem_termo`; 13 leituras inválidas (lat 200, -91, lng 181, -180.5, infinito, NaN, precisão negativa e infinita, lat ausente, lat em texto, tipo desconhecido, item vazio, item não texto); precisão limitada a 100000; no raio grava sem lat, lng e precisão e devolve 33 m arredondado; atrasado depois da tolerância; a 2 km grava lat, lng e precisão com fora_do_local; fora do local seguido de no raio vira presente; antes e depois da janela 409; duas entradas em `Promise.all` geram um registro e um 200 (a outra 409 `ja_registrado`); presente às 18h41 e toque às 19h20 continua presente com 409; saída sem entrada `sem_entrada`; saída antes do fim `encerrada_antes`, depois `confirmada`, segunda `ja_registrado`; saída ignora lat/lng (até lat 200) e não guarda nada; duas saídas em paralelo geram um registro; `tratarPedido`: 401 sem token, JSON inválido e corpo não objeto 400, `usuarioId` do corpo ignorado, 405 para GET.
- `supabase/tests/checkin.test.sql` (26): authenticated e anon sem EXECUTE nas duas funções (has_function_privilege e chamada real com 42501); service_role com EXECUTE; saída antes de entrada devolve falso sem registro; coordenadas com presente, precisão com atrasado e sem_resposta recusados (22023); fora_do_local e depois presente: dois registros, coordenadas e precisão só no primeiro e o de presente com lat, lng e precisão nulos; segunda entrada devolve falso, não cria registro e presente não vira atrasado; saída grava uma vez e sem coordenadas.
- `e2e/checkin.spec.ts` (8, demo com relógio, geolocalização e permissões do Playwright): botão só dentro da janela ("Check-in abre às 17:30" antes); no raio "Presença confirmada às 17:45"; "Encerrar" antes do fim e o Histórico mostra "Encerrada antes do fim"; item sem toque vira "Sem resposta"; fora do raio mostra a mensagem e depois confirma no raio; atraso; permissão negada mostra as instruções; revogar em Perfil (com confirmação) deixa o botão desabilitado; link do aviso destaca e foca o botão sem registrar sozinho; líder faz check-in em Minhas escalas chegando pelo link de `/`; estado vazio.
- Unitários novos: `src/cliente/localizacao.test.ts` (opções, uma chamada, sem watchPosition, motivos), `tests/minhasEscalas.test.ts` (estados) e 4 casos em `dadosDemo.test.ts` (sem coordenadas no raio, sem_termo, item de outra pessoa, sem_entrada).

## Evidência de TDD

RED, banco (antes da 0006):
```
$ npm run test:db
== checkin.test.sql
   1..26
   psql:.../supabase/tests/checkin.test.sql:28: ERROR:  function "checkin.registrar_entrada(uuid, checkin.situacao_entrada, timestamptz, int, double precision, double precision, int)" does not exist
RESULTADO: FALHOU (252 asserções executadas; arquivos com falha: checkin.test.sql)
```
GREEN: `RESULTADO: PASSOU (278 asserções)`, com as 26 asserções de checkin.test.sql em ok.

RED, função (antes de `src/servidor/`):
```
$ npx vitest run tests/funcao-checkin.test.ts
 Test Files  1 failed (1)
      Tests  no tests
```
(falha ao resolver `../src/servidor/checkin`). GREEN: `Test Files 1 passed (1) / Tests 41 passed (41)`.

RED, e2e (antes das telas):
```
$ npx playwright test e2e/checkin.spec.ts
  ✘ 1 ... o botão Fazer check-in só aparece dentro da janela ...
  ✘ 2 ... fora do raio ...   ✘ 3 ... atraso ...   ✘ 4 ... permissão negada ...
  ✘ 5 ... revogar ...        ✘ 6 ... link do aviso ...   ✘ 7 ... gestão ...
  7 failed
```
GREEN: `7 passed (8.4s)`; depois de ampliar o teste do líder e somar o estado vazio, 8 passaram, e a suíte completa 46.

Observação honesta: os unitários de `localizacao.ts`, `estadoDaEscala` e os casos novos de `dadosDemo` foram escritos logo depois do código (que já estava coberto pelo e2e em RED), não antes.

## Arquivos alterados

Novos: `supabase/migrations/0006_checkin.sql`, `supabase/tests/checkin.test.sql`, `netlify/functions/checkin.ts`, `src/servidor/{auth,checkin,bancoSupabase,bancoMemoria}.ts`, `src/shared/{checkinApi,minhasEscalas}.ts`, `src/cliente/localizacao.ts`, `src/cliente/localizacao.test.ts`, `src/telas/voluntario/Historico.tsx`, `tests/funcao-checkin.test.ts`, `tests/minhasEscalas.test.ts`, `e2e/checkin.spec.ts`.
Alterados: `src/cliente/{dados,dadosDemo,dadosSupabase,dadosDemo.test}.ts`, `src/telas/voluntario/{Inicio,Perfil}.tsx`, `src/telas/Rotas.tsx`, `src/estilo.css`, `e2e/perfis.spec.ts`, `tsconfig.json`, `package.json`, `README.md`.

## Revisão própria

- Privacidade: a localização só é lida em `checkin()` da tela Início, no clique, uma vez; o check-out não lê; o Perfil só consulta a Permissions API. No raio, o servidor manda `coordenadas: null` e o banco recusa coordenadas com presente/atrasado (dupla trava). O cliente não grava `registros` nem `entrada`/`saida`; lê `registros` só com `item_id, tipo, em`.
- Corrida: a decisão usa a `entrada` lida; a gravação condicional no banco decide o vencedor; quem perde recebe 409 `ja_registrado`. presente nunca vira atrasado nem fora_do_local (não está no conjunto permitido do `where`).
- Sem travessão nem emoji nos arquivos novos e alterados (conferido com grep). Pessoas inventadas.

## Ressalvas e decisões para o controlador

1. Local dos módulos do servidor: `src/servidor/` em vez de `netlify/functions/_auth.ts` e `_checkin.ts` (motivo acima). O brief citava `_auth.ts`; o controlador permitia `src/servidor/checkin.ts`.
2. `sem_termo` vale também para a saída, seguindo a ordem literal das verificações. Consequência: quem revogar o consentimento depois do check-in não consegue tocar "Encerrar" (o botão também fica desabilitado sem aceite). Se a intenção for exigir o termo só para a entrada (a saída não lê localização), é uma linha em `registrarCheckin` e na tela.
3. `autenticar` devolve `{ usuarioId, email }` (decisão do controlador); o brief citava `{ usuarioId, vinculos }`. Os vínculos não são necessários: o item é conferido pelo `usuario_id` do vínculo.
4. Três testes da Task 4 em `e2e/perfis.spec.ts` dependiam do botão "Fazer check-in" provisório, que existia sem escala. Agora o botão só aparece com escala na janela (pedido desta tarefa), então eles passaram a conferir o aviso "Aceite o termo para liberar o check-in" e a confirmação da revogação; o bloqueio do botão com escala aberta está em `checkin.spec.ts`.
5. Não feito (fora do pedido explícito): a especificação diz que, com o app aberto, uma leitura fora do raio depois do check-in oferece o check-out. Como a leitura só acontece no toque de entrada, não há leitura depois da presença; fica para decisão.
6. `bancoSupabase` e `autenticar` não têm teste automático contra um Supabase real (só a conferência do empacotamento e do 401). As funções SQL que ele chama estão cobertas pelo pgTAP. A conferência ponta a ponta fica para o roteiro do piloto.
7. Início mostra itens até 6 horas depois do fim (para o check-out pelo aviso), e o Histórico mostra itens já terminados; nesse intervalo o item aparece nos dois.
8. O modo demonstração passa a empacotar `src/servidor/checkin.ts` no cliente (lógica pura, sem chave nem Supabase), para usar a mesma decisão do servidor.

## Fix round 1

### O que mudou
- Achado 1 (Important): o check-out não exige mais o termo. Em `src/servidor/checkin.ts` a conferência de `termoVigente` saiu do caminho comum e ficou só na entrada (depois de "item de outra pessoa", antes das regras). Em `Inicio.tsx` o botão "Encerrar" não depende mais de `liberado` (só de `ocupado`). A demonstração usa o mesmo `registrarCheckin`, então mudou junto. Isso resolve a ressalva 2 do relatório original.
  - Vitest (servidor): "saída depois de revogar o termo funciona" (200 `encerrada_antes`, registro sem coordenadas) e "saída sem nunca ter aceitado o termo e sem entrada continua sem_entrada".
  - Vitest (demonstração): check-out depois de revogar funciona, e novo check-in em outro item devolve `sem_termo`. O auxiliar `escalarDiego` passou a devolver o item mais recente.
  - E2E: "depois de revogar o consentimento, Encerrar continua funcionando e novo check-in fica indisponível": entra no templo, revoga em Perfil, volta, "Fazer check-in" da sala de ensaio está desabilitado e "Encerrar" grava "Saída confirmada às 17:45, antes do fim".
- Achado 2 (Minor, privacidade): o teste do link do aviso agora conta, com `addInitScript` instalado antes do app, as chamadas a `getCurrentPosition` e `watchPosition`. Confere `{ atual: 0, observar: 0 }` depois de carregar, depois do link e depois de um tique da tela; `{ atual: 1, observar: 0 }` depois do toque; e continua `{ atual: 1, observar: 0 }` depois de "Encerrar" (o check-out não lê a localização).
- Achado 3 (Minor): o 500 de `netlify/functions/checkin.ts` usa o `json()` exportado de `src/servidor/checkin.ts`, com `Cache-Control: no-store`.

### RED e GREEN
- RED Vitest: `3 failed | 59 passed (62)` (os dois casos novos do servidor e o da demonstração).
- RED E2E: `checkin.spec.ts` com 1 falha, o teste novo de revogação: `expect(locator).toBeEnabled() failed` em "Encerrar". O teste com contador já passava antes da correção, porque o comportamento já era o certo.
- GREEN:
  - `npm test`: 16 arquivos, 159 testes, todos passaram.
  - `npx tsc --noEmit` e `npm run typecheck`: sem erros.
  - `npm run build`: ok.
  - Empacotamento esbuild da função: ok.
  - Playwright completo: 47 passaram.
