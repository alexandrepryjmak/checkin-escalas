# Publicação do Check-in de Escalas

Guia para colocar o app no ar com o projeto Supabase `timer-pro-ao-vivo` e a Netlify. Cada passo diz onde clicar, o que colar e como conferir. Faça na ordem. Onde aparecer `<SEU-SITE>`, `<REF-DO-PROJETO>` ou outro texto entre sinais de menor e maior, troque pelo seu valor. Nada neste guia traz chave ou endereço real.

O que você precisa antes de começar:

- Acesso de dono ao projeto Supabase `timer-pro-ao-vivo`.
- Acesso ao GitHub `alexandrepryjmak/checkin-escalas` e à sua conta da Netlify.
- Acesso ao Google Cloud Console.
- Duas contas Google diferentes: uma será a do dono da plataforma e outra a do administrador da igreja (veja o passo 7).
- Um computador com Node.js instalado, só para o passo 8.

Ordem sugerida: passos 1 a 5 (Supabase), passo 9 (criar o site na Netlify, ao menos até ver o endereço), passos 6 a 8, volta ao passo 9 para as variáveis, passos 10 a 12. O passo 6 precisa do endereço do site.

O projeto é compartilhado com outros apps. Tudo deste app mora no esquema `checkin`. Nada do que está aqui mexe no esquema `public` nem nas tabelas dos outros apps. Duas configurações do passo 6 valem para o projeto inteiro e pedem atenção.

## 1. Aplicar as migrações

As migrações são 12 arquivos na pasta `supabase/migrations/` do repositório, de `0001_esquema.sql` a `0012_chegada.sql`. Cada uma só pode rodar uma vez, na ordem.

Aviso: não rode a mesma migração duas vezes. A `0001` cria tipos e tabelas sem proteção contra repetição, então rodá-la de novo dá erro e pode deixar o esquema pela metade. Se uma migração falhar no meio, pare e não rode as seguintes. Anote o número do arquivo e a mensagem de erro e peça ajuda ao Claude antes de tentar de novo.

Pelo SQL Editor (caminho recomendado):

1. Abra o projeto no Supabase e clique em SQL Editor, no menu da esquerda.
2. Em outra aba, abra o arquivo `supabase/migrations/0001_esquema.sql` no GitHub e clique em Raw. Selecione tudo e copie.
3. No SQL Editor, clique em New query, cole e clique em Run. O resultado esperado é "Success. No rows returned".
4. Repita com `0002_seguranca.sql`, `0003_funcoes.sql` e assim por diante até `0012_chegada.sql`. Um arquivo por vez, uma consulta nova para cada um.

Pelo Supabase CLI (para quem já usa): com o projeto ligado por `supabase link --project-ref <REF-DO-PROJETO>`, o comando `supabase db push` aplica as migrações pendentes. Como o projeto é compartilhado, o CLI pode reclamar de migrações de outros apps que ele não conhece. Se isso acontecer, volte ao SQL Editor. Este caminho não foi testado aqui.

Os testes `npm run test:db` rodam num Postgres descartável na sua máquina. Não aponte esses testes para o projeto real, porque eles criam e apagam dados.

Como conferir: no SQL Editor, rode as duas consultas abaixo.

```sql
select count(*) from pg_tables where schemaname = 'checkin';
select count(*) from pg_views where schemaname = 'checkin';
```

O esperado é 14 tabelas e 1 visão (`registros_visiveis`).

## 2. Expor o esquema `checkin`

1. No Supabase, clique em Project Settings (engrenagem) e depois em Data API. Em painéis mais antigos o nome é API.
2. No campo Exposed schemas, acrescente `checkin` à lista. Mantenha os que já estavam lá, como `public`.
3. Clique em Save.

Como conferir: com o site no ar, ao entrar no app não pode aparecer o erro `PGRST106` nem a frase "The schema must be one of the following". Se aparecer, o esquema não foi salvo na lista.

## 3. Extensões e as duas rotinas do banco

1. No Supabase, clique em Database e depois em Extensions. Procure `pg_cron` e `pg_net` e deixe as duas ativadas (toggle ligado).
2. No SQL Editor, rode:

```sql
select jobname, schedule from cron.job;
```

Como conferir: devem aparecer duas linhas, `checkin-avisos` com `* * * * *` e `checkin-limpeza` com `0 6 * * *`. Se as duas existem, está pronto. Se a consulta der o erro `relation "cron.job" does not exist`, a extensão `pg_cron` não foi instalada: ligue-a (item 1) e siga o parágrafo abaixo.

Se faltar alguma, quase sempre a extensão estava desligada quando as migrações rodaram. As migrações 0007 e 0010 não dão erro nesse caso, só deixam de agendar. Ligue a extensão e rode os dois comandos abaixo. Repetir não duplica a rotina, porque o mesmo nome troca a agenda.

```sql
select cron.schedule('checkin-avisos', '* * * * *', 'select checkin.tique_avisos()');
select cron.schedule('checkin-limpeza', '0 6 * * *', 'select checkin.limpar_registros()');
```

Se a extensão `pg_net` estava desligada na migração 0007, o relógio gira e vira as situações, mas não chama a função de avisos. Ligue a `pg_net` e siga. Não precisa rodar a migração de novo.

Se o `pg_cron` ou o `pg_net` não puderem ser usados no seu plano, existe uma alternativa com agendador da Netlify, descrita no README, seção Avisos. Ela tem custo: uma função por minuto são cerca de 43.200 execuções por mês e consomem os créditos do plano gratuito (300 por mês). Com a alternativa, use intervalo de 5 minutos ou mais.

## 4. Conferir o dono das tabelas

As funções do banco com `SECURITY DEFINER` e as tabelas do esquema precisam pertencer a um papel que passe por cima da segurança por linha. No Supabase esse papel é o `postgres`. Se o dono fosse outro, as funções de Quem já chegou, avisos e limpeza leriam menos linhas do que deveriam.

No SQL Editor, rode:

```sql
select 'tabela' as tipo, c.relname as nome, pg_get_userbyid(c.relowner) as dono, r.rolbypassrls
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  join pg_roles r on r.oid = c.relowner
 where n.nspname = 'checkin' and c.relkind = 'r'
union all
select 'funcao', p.proname, pg_get_userbyid(p.proowner), r.rolbypassrls
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  join pg_roles r on r.oid = p.proowner
 where n.nspname = 'checkin' and p.prosecdef
 order by 1, 2;
```

Como conferir: a coluna `dono` deve ser `postgres` em todas as linhas e `rolbypassrls` deve ser `true` em todas. Se alguma linha mostrar outro dono ou `false`, não siga para o piloto. Anote o resultado e fale com o Claude.

## 5. Tempo real de Quem já chegou

A tela Quem já chegou se atualiza na hora quando a tabela `checkin.itens_escala` está na publicação `supabase_realtime`. A migração 0008 faz isso sozinha. Se ela falhar, a tela continua funcionando, porque também consulta o banco a cada 30 segundos. Então isto é uma melhoria, não uma exigência.

```sql
select schemaname, tablename from pg_publication_tables
 where pubname = 'supabase_realtime' and schemaname = 'checkin';
```

Como conferir: deve voltar uma linha, `checkin` e `itens_escala`. Se voltar vazio, rode:

```sql
alter publication supabase_realtime add table checkin.itens_escala;
```

## 6. Login com Google

O app só aceita login Google. Este passo tem três partes.

Parte A, o cliente no Google (se este projeto Supabase ainda não tem Google ligado):

1. No Google Cloud Console, abra APIs e serviços, Tela de permissão OAuth. Configure o nome do app, o e-mail de suporte e deixe o status como Em produção. No status Teste, só entram as pessoas listadas como usuários de teste.
2. Abra Credenciais, Criar credenciais, ID do cliente OAuth, e escolha o tipo Aplicativo da Web.
3. Em URIs de redirecionamento autorizados, cole o endereço de retorno do Supabase. Ele aparece em Authentication, Providers, Google, no campo Callback URL. Tem o formato `https://<REF-DO-PROJETO>.supabase.co/auth/v1/callback`.
4. Crie e copie o ID do cliente e a chave secreta.

Parte B, ligar no Supabase:

1. Em Authentication, Providers, abra Google e ligue o provedor.
2. Cole o ID do cliente e a chave secreta e salve.

Atenção: a configuração do Google vale para o projeto inteiro. Se outro app do `timer-pro-ao-vivo` já usa login Google, o provedor já está ligado. Nesse caso pule as partes A e B e não troque o ID nem a chave. O endereço de retorno do Supabase é o mesmo para todos os apps do projeto, então o cliente do Google que já existe serve. Siga direto para a parte C.

Parte C, o endereço do site (precisa do `<SEU-SITE>`, ver passo 9):

1. Em Authentication, URL Configuration, em Redirect URLs, acrescente `https://<SEU-SITE>` e `https://<SEU-SITE>/**`.
2. O campo Site URL também é único do projeto. Se este for o único app do projeto, coloque `https://<SEU-SITE>`. Se houver outros apps, deixe o Site URL como está e use só a lista de Redirect URLs. O app pede o retorno para o próprio endereço de onde o login começou, então a lista basta.

Duas regras de segurança, também valem para o projeto inteiro:

- Ligue o provedor Google (Authentication, Providers, Google). Não é preciso desligar o cadastro por e-mail e senha do projeto: o app aceita só identidades Google, e isso é imposto no banco (migração `0011_identidade_google.sql`). O dono da plataforma e o vínculo de cada pessoa são reconhecidos pelo e-mail da identidade Google dela, nunca pelo e-mail do token. Uma conta de e-mail e senha, mesmo com o e-mail de um administrador ou do dono, não é ligada a nenhum vínculo, não é dono e não lê nada. Por isso os outros apps do projeto não são afetados.
- Deixe Anonymous sign-ins desligado, por higiene (contas anônimas também não têm identidade Google e não acessam nada neste app).

Como conferir: abra `https://<SEU-SITE>` num navegador, toque em entrar com Google e escolha uma conta. Você deve voltar ao site, já logado. Uma conta sem cadastro na igreja cai na tela "sem acesso", e isso é o esperado até o passo 11.

## 7. Dono da plataforma

O dono da plataforma cria igrejas e vê só números. No SQL Editor, rode, trocando o e-mail pela conta Google que será a do dono:

```sql
insert into checkin.donos_plataforma (email) values ('<EMAIL-GOOGLE-DO-DONO>');
```

O e-mail é gravado em minúsculas e sem espaços.

Importante: o e-mail do dono nunca pode ser membro de uma igreja no app. Foi uma decisão de projeto, para o dono não ler nomes, escalas e localização por um vínculo. O app recusa esse e-mail ao criar a igreja e ao convidar administrador, e não liga vínculo a ele no login. Por isso você precisa de uma segunda conta Google para ser administrador da sua própria igreja, e de uma terceira para testar como voluntário, se quiser.

Como conferir:

```sql
select count(*) from checkin.donos_plataforma;
```

O esperado é 1. Depois entre no site com essa conta: o menu deve mostrar apenas Igrejas e Números.

## 8. Chaves VAPID dos avisos

Os avisos no celular usam um par de chaves, gerado uma vez. No terminal do seu computador:

```
npx web-push generate-vapid-keys
```

O comando mostra Public Key e Private Key. Guarde as duas num lugar seguro e não as cole em conversas.

- A Public Key vai em duas variáveis da Netlify: `VITE_VAPID_PUBLIC_KEY` e `VAPID_PUBLIC_KEY`, com o mesmo valor.
- A Private Key vai só em `VAPID_PRIVATE_KEY`, nunca com prefixo `VITE_`.

Se perder a chave privada, gere um par novo. Nesse caso as pessoas precisam ativar os avisos de novo no celular.

Como conferir: as duas chaves têm texto longo, sem espaços, e a pública é diferente da privada.

## 9. Netlify

1. Na Netlify, clique em Add new site, Import an existing project, GitHub, e escolha o repositório `alexandrepryjmak/checkin-escalas`.
2. Escolha a branch de produção (`main`).
3. Os campos de build já vêm do arquivo `netlify.toml`: comando `npm run build`, pasta de publicação `dist` e pasta das funções `netlify/functions`. Não precisa preencher nada. Se o build reclamar da versão do Node, crie a variável `NODE_VERSION` com o valor `22`.
4. Antes de publicar, ou logo depois, abra Site configuration, Environment variables e crie as variáveis da tabela abaixo. Deixe o escopo padrão (todos os escopos), porque as funções também leem as variáveis.
5. Anote o endereço do site, no formato `https://<SEU-SITE>.netlify.app`, e use no passo 6.

Variáveis de ambiente, montadas a partir do código:

| Variável | De onde vem o valor | Pública ou secreta |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Supabase, Project Settings, Data API, Project URL | Pública (vai para o navegador) |
| `VITE_SUPABASE_ANON_KEY` | Supabase, Project Settings, API Keys, chave anon (ou publishable) | Pública (vai para o navegador) |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase, Project Settings, API Keys, chave service_role (ou secret) | Secreta, nunca com `VITE_` |
| `VITE_VAPID_PUBLIC_KEY` | Public Key do passo 8 | Pública (vai para o navegador) |
| `VAPID_PUBLIC_KEY` | A mesma Public Key do passo 8 | Pública, usada só nas funções |
| `VAPID_PRIVATE_KEY` | Private Key do passo 8 | Secreta |
| `VAPID_SUBJECT` | Um contato seu no formato `mailto:<SEU-EMAIL-DE-CONTATO>` | Usada só nas funções, não é chave |
| `AVISOS_SEGREDO` | Valor longo e aleatório que você gera (veja abaixo) | Secreta |
| `VITE_NOME_APP` | Opcional. Nome mostrado no app. Sem ela, o nome é "Check-in de Escalas" | Pública |

As funções usam `SUPABASE_URL` e `SUPABASE_ANON_KEY` quando existem e, se não existirem, usam as duas variáveis `VITE_` acima. Por isso não é preciso criá-las.

Para gerar o `AVISOS_SEGREDO`, no terminal do computador:

```
openssl rand -hex 32
```

Isso devolve 64 caracteres. Se o computador não tiver `openssl`, use `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Copie o valor, ele será usado também no passo 10. A chave service_role dá acesso total ao banco, então nunca a cole no código, no GitHub ou em conversas. Se a Netlify oferecer a opção de marcar a variável como secreta (Contains secret values), marque nas três secretas.

As variáveis com `VITE_` entram no site na hora do build. Se mudar uma delas depois, faça um novo deploy (Deploys, Trigger deploy, Clear cache and deploy site).

Como conferir: o deploy termina com "Published". Abra `https://<SEU-SITE>` e a tela de entrada deve aparecer sem o aviso de demonstração. Em Functions, na Netlify, devem aparecer `checkin` e `enviar-avisos`.

## 10. O relógio dos avisos

O banco precisa saber o endereço da função `enviar-avisos` e o segredo. No SQL Editor, troque os dois valores e rode:

```sql
insert into checkin.config_interna (chave, valor) values
  ('url_enviar_avisos', 'https://<SEU-SITE>/.netlify/functions/enviar-avisos'),
  ('segredo_avisos', '<O-MESMO-VALOR-DE-AVISOS_SEGREDO>')
on conflict (chave) do update set valor = excluded.valor;
```

O segredo tem de ser idêntico ao `AVISOS_SEGREDO` da Netlify, sem espaço no começo nem no fim. A tabela `checkin.config_interna` não é legível por nenhum papel de cliente. Enquanto as duas linhas não existem, o relógio só vira as situações e não chama a função.

Como conferir, em duas etapas. Primeiro, as linhas existem (sem mostrar o segredo):

```sql
select chave, length(valor) as tamanho from checkin.config_interna;
```

Depois, no terminal do computador, teste a função com o segredo certo, que deve responder 200 e os números zerados, e sem o segredo, que deve responder 401:

```
curl -i -X POST https://<SEU-SITE>/.netlify/functions/enviar-avisos -H "x-avisos-segredo: <O-MESMO-VALOR-DE-AVISOS_SEGREDO>"
curl -i -X POST https://<SEU-SITE>/.netlify/functions/enviar-avisos
```

A primeira resposta traz `{"enviados":0,"falhas":0,"inscricoes_removidas":0}` quando não há aviso devido. Depois que um aviso real for enviado, confira também as execuções:

```sql
select status, return_message, start_time from cron.job_run_details order by start_time desc limit 5;
select status_code, error_msg, created from net._http_response order by created desc limit 5;
```

O `status_code` 200 mostra que a função respondeu.

## 11. A primeira igreja

1. Entre no site com a conta Google do dono da plataforma (passo 7). Abra Igrejas.
2. Em Nova igreja, preencha: Nome da igreja `Transforme`, Cidade `São Francisco do Sul`, Fuso horário `America/Sao_Paulo` (já vem marcado) e E-mail do administrador, que deve ser a segunda conta Google, diferente da do dono. Clique em Criar igreja.
3. Toque em Sair. Isso também desliga os avisos deste aparelho.
4. Entre com a conta Google do administrador. O app liga o e-mail dela à igreja e abre com o menu Quem já chegou, Escalas, Participação, Configurações e Minhas escalas.
5. Em Configurações, Pessoas, corrija o nome da pessoa administradora (nasce com a parte do e-mail antes do arroba). Depois siga o roteiro do piloto, que começa cadastrando um local, um ministério e três pessoas de teste.

Se o e-mail do administrador for o mesmo do dono, o app recusa com a mensagem "O dono da plataforma não pode ser administrador de uma igreja". É o comportamento esperado.

Como conferir: com a conta do administrador, o menu mostra Configurações. Com a conta do dono, em Números, a igreja aparece com 1 pessoa ativa. Em Configurações, Registro, aparece "Igreja criada pelo dono da plataforma".

## 12. Conferir no ambiente real

Os testes automáticos rodam com banco descartável e sem celular de verdade. Estes itens só dá para conferir no projeto real. Faça depois do roteiro do piloto ter gerado algumas chegadas. Marque cada um.

1. A tabela `checkin.registros` não tem colunas de coordenadas. No SQL Editor, que roda com o papel dono do banco e por isso lê a tabela direto:

```sql
select column_name from information_schema.columns
 where table_schema = 'checkin' and table_name = 'registros' order by ordinal_position;
select tipo, situacao, distancia_m from checkin.registros order by em desc limit 10;
```

   A primeira consulta deve devolver só `id`, `igreja_id`, `item_id`, `tipo`, `situacao`, `em`, `distancia_m` e `criado_em`. Na segunda, só a linha `fora_do_local` (a caminho) traz a distância, em múltiplos de 100; as linhas de chegada (`presente`, `atrasado`) e de saída trazem a distância nula.

2. Token vencido ou ausente recebe 401 da função `checkin` (a que grava chegada e saída). No terminal do computador:

```
curl -i -X POST https://<SEU-SITE>/.netlify/functions/checkin -H "Content-Type: application/json" -d '{"itemId":"x","tipo":"saida"}'
curl -i -X POST https://<SEU-SITE>/.netlify/functions/checkin -H "Content-Type: application/json" -H "Authorization: Bearer token-invalido" -d '{"itemId":"x","tipo":"saida"}'
```

   As duas respostas devem ser `401` com `{"erro":"nao_autenticado"}`. Para o caso de token realmente vencido, copie o token de uma sessão do navegador, espere mais de uma hora e repita com ele no lugar de `token-invalido`. O tempo de vida padrão do token do Supabase é de uma hora. A resposta também deve ser 401.

3. A fila do pg_net não pode ser lida por papéis de cliente. Ela guarda o cabeçalho com o segredo dos avisos.

```sql
select has_schema_privilege('anon', 'net', 'usage') as anon_esquema,
       has_schema_privilege('authenticated', 'net', 'usage') as auth_esquema,
       has_table_privilege('anon', 'net.http_request_queue', 'select') as anon_fila,
       has_table_privilege('authenticated', 'net.http_request_queue', 'select') as auth_fila,
       has_table_privilege('anon', 'net._http_response', 'select') as anon_resposta,
       has_table_privilege('authenticated', 'net._http_response', 'select') as auth_resposta;
```

   O esperado é `false` em todas as colunas. Se alguma vier `true`, rode `revoke all on schema net from anon, authenticated; revoke all on all tables in schema net from anon, authenticated;` e repita a consulta. A função do relógio continua funcionando, porque roda como dono do banco. Se não tiver certeza do efeito, pare e consulte o Claude.

4. O banco não é aberto para quem não entrou. No terminal, com a chave anon do projeto:

```
curl -i "https://<REF-DO-PROJETO>.supabase.co/rest/v1/igrejas?select=*" -H "apikey: <CHAVE-ANON>" -H "Accept-Profile: checkin"
```

   O esperado é um erro de permissão (`42501`, "permission denied for schema checkin") e nenhuma linha.

5. Duração da função de avisos e consumo de créditos. Na Netlify, abra Logs, Functions, `enviar-avisos` e anote a duração das execuções (campo Duration). Depois abra a página de uso da conta (Usage and billing) e veja quantos créditos foram gastos no mês. O README, seção Custo no Netlify, explica a conta: 1 GB-hora custa 10 créditos. A duração real ainda não foi medida e é uma informação que o piloto deve trazer.

6. Limite de linhas do PostgREST (Max rows). Participação e Quem já chegou leem em páginas de 1000 linhas e assumem que o servidor entrega 1000 por pedido. Se o limite do projeto for menor, o app para na primeira página curta e mostra menos dados sem avisar. No Supabase, abra Project Settings, Data API e veja o campo Max rows. O valor padrão é 1000. Se estiver abaixo de 1000, mude para 1000 ou mais e salve. Como o projeto é compartilhado, aumentar o limite vale também para os outros apps.

7. As rotinas rodam de verdade. Um dia depois da publicação:

```sql
select j.jobname, d.status, d.return_message, d.start_time
  from cron.job_run_details d join cron.job j using (jobid)
 order by d.start_time desc limit 10;
```

   O `checkin-avisos` deve ter uma execução por minuto com status `succeeded`, e o `checkin-limpeza` uma execução às 06:00 UTC (03:00 em Brasília).

8. Entrega real de aviso, instalação no iPhone, toque no aviso e abertura na escala certa. Isso é o roteiro do piloto, em `docs/roteiro-piloto.md`.

9. Texto do termo. O texto está marcado como "em validação jurídica". Peça a revisão antes de entrar a segunda igreja. Mudar o texto exige mudar a versão do termo, e todos precisam aceitar de novo. O texto foi reescrito em 06/12/2026 (sem coordenadas guardadas, sem mapa para o líder) mantendo a versão `2026-12-v1`, porque ninguém o aceitou ainda em ambiente real.

10. Quem administra o projeto Supabase tem acesso técnico ao banco (situações, horários e distâncias; nenhuma coordenada de voluntário é guardada). Isso é um compromisso de organização, não de código. Escreva na política de privacidade quem tem esse acesso e para quê.

11. Mapa e OpenStreetMap. O único mapa do app fica em Configurações, Locais, onde o administrador marca o ponto do local. Ele carrega as imagens do OpenStreetMap, que não recebe nenhum dado de voluntário. Confira que Quem já chegou não abre mapa.

12. O `postgres` lê `auth.identities`. A função `checkin.email_google()` roda como `postgres` e reconhece o dono e cada vínculo pela identidade Google. Sem esse privilégio, ninguém entra no app.

```sql
select has_table_privilege('postgres', 'auth.identities', 'select');
```

   O esperado é `true`. Se vier `false`, pare e fale com o Claude antes do piloto.

13. Nenhuma função do esquema `checkin` ficou aberta a quem não entrou. Os privilégios padrão do projeto podem ter dado execução a `anon` ou a todos.

```sql
select p.proname, pg_get_function_identity_arguments(p.oid) as argumentos
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'checkin'
   and (has_function_privilege('anon', p.oid, 'execute')
        or exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                    where a.grantee = 0 and a.privilege_type = 'EXECUTE'));
```

   O esperado é nenhuma linha. Se aparecer alguma, rode `revoke execute on function checkin.<nome>(<argumentos>) from public, anon;` para cada uma e repita a consulta.

14. As duas rotinas existem mesmo quando a extensão foi ligada depois das migrações. Repita a consulta do passo 3 (`select jobname, schedule from cron.job;`). O erro `relation "cron.job" does not exist` também quer dizer que o `pg_cron` não está instalado: ligue a extensão e rode os dois `cron.schedule` do passo 3.
