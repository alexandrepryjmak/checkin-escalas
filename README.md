# Check-in de Escalas

Aplicativo web para o voluntário confirmar que chegou ao local da escala, para igrejas. O voluntário toca em Cheguei e a equipe fica sabendo. O líder abre Quem já chegou e vê quem chegou, quem chegou depois do início, quem está a caminho e quem ainda não confirmou. O nome "Check-in de Escalas" é provisório e continua só como nome do produto: nas telas a pessoa lê chegada e saída. O piloto é na Transforme. As outras igrejas entram por convite do dono da plataforma.

Stack: Vite, React 18, TypeScript, Supabase (esquema `checkin`) e Netlify. Somente planos gratuitos.

## Arquitetura

O app é um PWA em React que fala direto com o Supabase para ler e para gravar o cadastro, com a segurança por linha do banco decidindo quem vê e altera o quê. As gravações de chegada e saída passam por uma função Netlify (`netlify/functions/checkin.ts`), que confere o token do usuário e usa a chave de serviço, porque nenhum cliente grava em `registros`. O relógio dos avisos e a limpeza diária rodam dentro do banco, com `pg_cron`. Quando há aviso devido, o banco chama a função Netlify `enviar-avisos`, que manda a notificação com Web Push. As regras ficam em `src/shared` (usadas pelo app e pelo servidor), a lógica das funções em `src/servidor` e o banco em `supabase/migrations`. O projeto Supabase é compartilhado com outros apps, por isso tudo mora no esquema `checkin`.

## Rodar localmente

```
npm install
npm run dev
```

O servidor de desenvolvimento abre em http://localhost:5173. Sem `VITE_SUPABASE_URL`, o app abre em modo demonstração, com dados inventados e um seletor de perfil no alto da tela. Com o Supabase configurado, `/?demo=1` força a demonstração.

## Testes

- `npm test`: Vitest, uma vez.
- `npm run test:db`: sobe um Postgres 16 descartável, aplica as migrações e roda os testes pgTAP de `supabase/tests`. Nunca aponte para o projeto real.
- `npx playwright test`: testes de ponta a ponta no modo demonstração. Sobem o Vite sozinhos, só no Chromium. Se o Chromium do Playwright não puder ser baixado, aponte para um Chrome instalado: `PLAYWRIGHT_CHROME_PATH=/usr/bin/google-chrome npx playwright test`.
- `npm run build`: confere os tipos e gera `dist`. `npm run typecheck` só confere os tipos.
- `npm run prints`: gera as imagens do modo demonstração em `docs/prints`, para o pull request.

## Variáveis de ambiente

A tabela completa, com a origem de cada valor, está em `docs/publicacao.md`, passo 9. Resumo:

- No navegador (prefixo `VITE_`): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_VAPID_PUBLIC_KEY` e, opcional, `VITE_NOME_APP`.
- Só nas funções Netlify, nunca com prefixo `VITE_`: `SUPABASE_SERVICE_ROLE_KEY`, `AVISOS_SEGREDO`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` e `VAPID_SUBJECT`. A URL e a chave anônima vêm de `SUPABASE_URL` e `SUPABASE_ANON_KEY` ou, se ausentes, das variáveis `VITE_`.

## Publicação e piloto

- `docs/publicacao.md`: passo a passo da publicação (Supabase, Google, Netlify) e a lista de conferências no ambiente real.
- `docs/roteiro-piloto.md`: roteiro para os celulares reais.
- `docs/estado.md`: estado do projeto, decisões e pendências.
- `docs/superpowers/specs/2026-12-05-checkin-escalas-design.md`: especificação.
- `docs/superpowers/plans/2026-12-05-checkin-escalas.md`: plano de construção.

## Perfis

Cinco perfis, com menus próprios: dono da plataforma, administrador da igreja, líder de ministério, consulta e voluntário. O login é só com conta Google, e o banco impõe isso: dono e vínculos são reconhecidos pelo e-mail da identidade Google (`checkin.email_google()`), nunca pelo e-mail do token, então uma conta de e-mail e senha do mesmo projeto não ganha acesso. A pessoa entra se o e-mail da conta estiver cadastrado em Pessoas de alguma igreja ativa. Ao entrar, `checkin.vincular_pessoa()` liga a conta ao cadastro. Quem tem vínculo em mais de uma igreja escolhe a igreja no app. Quem tem perfil de gestão também pode ser escalado: o item Minhas escalas, no menu de administrador, líder e consulta, abre a mesma tela de chegada do voluntário.

- Voluntário: Início, Histórico e Perfil.
- Líder: Quem já chegou, Painel, Escalas, Relatórios e Minhas escalas. Vê só os ministérios que lidera: os ligados a ele em Pessoas e, desde a versão 2, todos os que estão abaixo das unidades da Estrutura que ele lidera.
- Consulta: Quem já chegou, Painel e Relatórios da igreja toda, sem edição, mais Minhas escalas.
- Administrador: tudo do líder para a igreja toda, mais Configurações.
- Dono da plataforma: Igrejas e Números.

Igreja desativada não dá acesso a ninguém. Uma pessoa nunca é apagada pelo app, só desativada, e a igreja nunca fica sem administrador ativo.

## Configurações

Área do administrador, com oito seções.

- Locais: nome, endereço, ponto no mapa (Leaflet com OpenStreetMap) e raio em metros. O padrão é 100. É a única tela do app com mapa.
- Ministérios: nomes editáveis, únicos na igreja, e a lista de funções de cada um (Vocal, Guitarra...), escolhidas para cada pessoa ao montar a escala.
- Estrutura (opcional, migração `0015_estrutura.sql`): níveis com nome e ordem (Campus, Área, Departamento...), unidades em árvore, ministérios ligados às unidades, líderes de cada unidade e o organograma em lista recuada. O banco recusa ciclo, unidade acima de outra igreja e apagar unidade com unidades ou ministérios abaixo. Só pessoa ativa com perfil líder ou administrador lidera unidade, e desativar a pessoa ou tirar dela esse perfil apaga as lideranças de unidade (com linha no Registro): reativar ou repromover não devolve o acesso sozinho. A regra de escopo está em `checkin.lidero`, que as políticas já usavam: mover ou apagar unidade, desligar ministério, rebaixar ou desativar o líder muda o acesso na hora. Igreja sem estrutura funciona como antes.
- Tipos (opcional): tipos de evento, escolhidos ao criar o evento, e tipos de escala, escolhidos ao criar a escala.
- Pessoas: nome, e-mail Google, perfil e ministérios. Desativar mantém o histórico. Há importação de várias pessoas por planilha (exceljs), que pula e-mails já cadastrados.
- Regras de chegada: aviso 10 minutos antes do início, o voluntário pode avisar a chegada a partir de 30 minutos antes, tolerância de 15 minutos para chegada no horário, confirmação aceita até 60 minutos depois do início, raio padrão de 100 metros, guarda de 12 meses e quem vê a distância aproximada de quem ainda não chegou (administrador e líder por padrão; no banco, a coluna `regras_igreja.local_exato_para`). A regra de ler a localização só no toque em Cheguei não é configurável.
- Guarda de dados: prazo em meses.
- Registro: quem cadastrou, alterou ou apagou o quê.

## Escalas

Cada item liga uma pessoa a um local, com data, início e fim, dentro de um evento. A escala pode repetir toda semana por até 12 semanas e pode terminar no dia seguinte. A mesma pessoa pode ter vários itens no mesmo dia, em locais diferentes, mas o banco recusa o mesmo evento, local e início repetido para a mesma pessoa. O administrador escala qualquer pessoa. O líder escala só nos ministérios que lidera e só pessoas ligadas a eles. Tipo de evento, tipo de escala e a função de cada pessoa são opcionais; a função aparece na lista de escalas, em Quem já chegou, no cartão do voluntário e no aviso de escalado ("Função: Vocal."). O banco só aceita função do mesmo ministério do item. Função e tipo de escala também ficam travados depois que a escala começa. O tipo de um evento que já existe é definido pelo administrador na lista de Eventos da tela Escalas.

Escala que já começou não pode ser alterada nem apagada pelo app. Ela conta como iniciada quando o botão Cheguei passa a aparecer ou quando já há chegada registrada. Evento com histórico também não pode ser apagado.

## Chegada e saída

O voluntário vê as próprias escalas em Início. Na janela de chegada, toca em Cheguei e o app lê a localização uma vez a cada toque. A leitura vai à função `checkin`, que calcula a distância até o local, decide e descarta a leitura:

- Dentro do raio, até o fim da tolerância: chegou (no banco, `presente`). Depois da tolerância: chegou depois do início (`atrasado`). A imprecisão da leitura, até 150 metros, é descontada a favor do voluntário. Nenhuma distância é guardada (o banco recusa distância em registro que não seja `fora_do_local`), e a resposta ao celular traz só a situação.
- Fora do raio: a caminho (`fora_do_local`). Fica guardada só a distância arredondada aos 100 metros, no mínimo 100. O voluntário pode tocar de novo ao chegar, enquanto a janela estiver aberta.
- Sem confirmação até o fechamento da janela: sem confirmação (`sem_resposta`). Quem estava a caminho e não tocou de novo também aparece como sem confirmação depois que a janela fecha.
- Saída: o aviso na hora do fim leva ao botão Estou saindo, que também pode ser tocado antes do fim (saiu antes do fim, `encerrada_antes`). Sem toque, até uma hora depois do fim: saída sem confirmação (`nao_confirmada`).

Regras do servidor: o termo de consentimento vigente é exigido só para avisar a chegada. Estou saindo não lê localização e funciona mesmo depois de revogar o termo. Dois toques seguidos ou em dois aparelhos geram um registro só, pela gravação atômica em `registrar_entrada` e `registrar_saida`. O app não oferece saída por detecção de saída do raio, porque isso exigiria uma segunda leitura de localização. Localização negada mostra as instruções para Android (Chrome) e iPhone (Safari).

## Avisos

O celular avisa o voluntário antes do início da escala ("Sua escala começa em N minutos", com a antecedência da igreja; "Sua escala está começando" quando o aviso sai atrasado) e na hora do fim ("Sua escala terminou"). Tudo cabe nos planos gratuitos.

Desde a versão 2 (migração `0014_avisos_v2.sql`) os avisos são seis:

- Escalado: "Você foi escalado" (ou "Sua escala mudou" quando horário ou local mudam) assim que o item é criado, se o início ainda está longe. Vários itens novos da mesma pessoa de uma vez viram um aviso só ("Você foi escalado em N datas", com a data mais próxima). Item que já começou ou começa em minutos não recebe, porque o aviso de chegada cobre.
- Véspera: "Sua escala é amanhã", no dia anterior a partir da hora da igreja (18 h por padrão, campo "Hora do lembrete da véspera" em Regras de chegada), no fuso da igreja. Não sai para item criado ou alterado menos de 12 horas antes dessa hora.
- Chegada: como antes, valendo também para quem tocou fora do local.
- Reforço: "Sua escala já começou", do início ao fechamento, para quem ainda não confirmou, 5 minutos ou mais depois do aviso de chegada.
- Saída: como antes.
- Resumo do líder: no início (até 30 minutos depois), uma vez por evento, ministério e horário, para os líderes do ministério e os administradores da igreja: "<evento>, <ministério>: N de M confirmaram a chegada. Sem confirmação: nomes" (até 5 nomes, depois "e mais K"). Só fica marcado como enviado depois de chegar a pelo menos um aparelho, ou quando ninguém tem aviso ativo.

Cada rodada manda primeiro o que é da hora (chegada, reforço, saída, resumo) e depois véspera e escalado, com até 5 envios ao mesmo tempo e um orçamento de 7 segundos: o que não começou fica para o próximo minuto, sem marca. Os escalados de uma pessoa são reivindicados juntos, numa ida só ao banco.

Mudar início, fim ou local de um item futuro zera as marcas de aviso (gatilho `itens_escala_zerar_avisos`). A notificação fica na tela até a pessoa tocar, vibra e tem uma tag por item e tipo. O serviço de push guarda o aviso por 15 minutos (chegada, reforço, saída, resumo) ou 12 horas (escalado, véspera). O cartão de avisos (Início, Minhas escalas e Quem já chegou) mostra se os avisos estão ativos, desligados ou bloqueados, e o botão "Enviar aviso de teste" chama a função `aviso-teste` (`netlify/functions/aviso-teste.ts`, lógica em `src/servidor/avisoTeste.ts`), que confere o token como a função `checkin` e manda o teste só aos aparelhos de quem pediu, no máximo um a cada 30 segundos por pessoa (`checkin.marcar_aviso_teste`, coluna `inscricoes_push.ultimo_teste_em`). O cartão aparece em Quem já chegou só para administrador e líder, que recebem o resumo.

### Como funciona

1. O relógio mora no banco. O `pg_cron` roda `checkin.tique_avisos()` a cada minuto (migração `0007_avisos.sql`). Essa função vira as situações vencidas (entrada sem confirmação fica `sem_resposta` quando a janela fecha e saída sem confirmação fica `nao_confirmada` uma hora depois do fim) e consulta `checkin.avisos_a_enviar()`.
2. Só se há aviso devido, o banco chama uma vez, com `pg_net`, a função Netlify `enviar-avisos`, mandando o segredo no cabeçalho `x-avisos-segredo`. Sem aviso devido, a Netlify não é acionada.
3. A função (`netlify/functions/enviar-avisos.ts`, lógica em `src/servidor/avisos.ts`) confere o segredo e pede ao banco a lista de avisos devidos. Carrega os detalhes em lotes de 100, reivindica cada aviso no banco (nunca sai duas vezes, mesmo com duas chamadas ao mesmo tempo) e envia a notificação a todos os aparelhos da pessoa com a biblioteca `web-push`. Aparelho que responde 404 ou 410 é apagado. A resposta traz só `{ enviados, falhas, inscricoes_removidas }`.
4. O app (`src/sw.ts`, `src/cliente/avisos.ts`) é um PWA. O service worker mostra a notificação e, ao tocar, abre o app em `/?item=<id>&acao=entrada` ou `saida`. A permissão de notificação só é pedida quando a pessoa toca em Ativar avisos (Perfil ou cartão em Início), nunca ao abrir a página. No iPhone o aviso só chega com o app instalado na tela inicial (iOS 16.4 ou mais novo).
5. O aparelho é de quem está logado nele agora. `checkin.salvar_inscricao` regrava o endereço no nome de quem entrou por último, só se apresentar as mesmas chaves do aparelho. O app desliga os avisos ao tocar em Sair e `checkin.remover_inscricao` só apaga o do próprio usuário.

### Variáveis de ambiente

| Variável | Onde | Para quê |
| --- | --- | --- |
| `VITE_VAPID_PUBLIC_KEY` | Netlify (build) | chave pública que o navegador usa para assinar |
| `VAPID_PUBLIC_KEY` | Netlify (funções) | a mesma chave pública |
| `VAPID_PRIVATE_KEY` | Netlify (funções) | chave privada, nunca com prefixo `VITE_` |
| `VAPID_SUBJECT` | Netlify (funções) | contato do servidor, por exemplo `mailto:contato@exemplo.com` |
| `AVISOS_SEGREDO` | Netlify (funções) | segredo que o banco manda em `x-avisos-segredo`. Sem ele a função recusa tudo |

Gerar as chaves VAPID, uma vez por produto: `npx web-push generate-vapid-keys`. Gerar o segredo: `openssl rand -hex 32`.

### Ligar o banco à função

Depois de aplicar a migração 0007 e publicar o site com as variáveis acima, rode no SQL Editor do Supabase, trocando o endereço e usando o mesmo valor de `AVISOS_SEGREDO`:

```sql
insert into checkin.config_interna (chave, valor) values
  ('url_enviar_avisos', 'https://SEU-SITE.netlify.app/.netlify/functions/enviar-avisos'),
  ('segredo_avisos', 'COLE-AQUI-O-MESMO-VALOR-DE-AVISOS_SEGREDO')
on conflict (chave) do update set valor = excluded.valor;
```

A tabela `checkin.config_interna` não é lida por nenhum papel de cliente. Enquanto as duas linhas não existem, o tique só vira as situações e não chama a função.

### Conferir `pg_cron` e `pg_net`

No Supabase, Database, Extensions, `pg_cron` e `pg_net` precisam estar ativas. A migração tenta ativar e segue em frente se não conseguir. Para conferir:

```sql
select extname from pg_extension where extname in ('pg_cron', 'pg_net');
select jobname, schedule, active from cron.job where jobname = 'checkin-avisos';
select status, return_message, start_time from cron.job_run_details order by start_time desc limit 5;
select status_code, error_msg, created from net._http_response order by created desc limit 5;
```

A primeira consulta deve devolver as duas extensões, a segunda a linha `checkin-avisos` ativa, e a quarta mostra `200` quando a função respondeu.

### Se `pg_cron` ou `pg_net` não estiverem disponíveis

Alternativa: agendar a função na Netlify, com um agendador mínimo que manda o cabeçalho do segredo. Em `netlify/functions/agenda-avisos.ts`:

```ts
export default async () => {
  await fetch(`${process.env.URL}/.netlify/functions/enviar-avisos`, {
    method: 'POST',
    headers: { 'x-avisos-segredo': process.env.AVISOS_SEGREDO ?? '' },
  })
}
export const config = { schedule: '*/5 * * * *' }
```

As situações vencidas também precisam de relógio. Rode `grant execute on function checkin.virar_situacoes(timestamptz) to service_role;` e chame `virar_situacoes` pelo mesmo agendador com a chave de serviço (`rpc` no esquema `checkin`).

Aviso de custo: no plano gratuito da Netlify (por créditos), uma função a cada minuto são cerca de 43.200 execuções por mês e divide os créditos com o tráfego do site. Por isso o caminho recomendado é o `pg_cron`, que chama a função só quando há aviso. Com a alternativa, prefira intervalos de 5 minutos ou mais e confira o consumo no painel da Netlify. O aviso de chegada tolera atraso, pois vale até o fechamento da janela. O de saída vale até 59 minutos depois do fim.

### A conferir (não dá para testar sem aparelho real)

Não dá para testar sem celular de verdade a entrega real de push (serviço do Google ou da Apple). O roteiro está em `docs/roteiro-piloto.md`. Ficam a conferir: entrega real do aviso no Android e no iPhone instalado, toque no aviso abrindo a escala certa, `pg_cron` e `pg_net` no projeto real, a duração da função `enviar-avisos` e a fila `net.http_request_queue` fechada aos papéis de cliente (guia `docs/publicacao.md`, passo 12).

## Quem já chegou, Painel e Relatórios

Quem já chegou (rota `/painel`): o líder, a consulta e o administrador escolhem uma data e, havendo mais de uma ocorrência no dia, a ocorrência. Veem os contadores (Chegaram, Chegaram depois do início, A caminho, Sem confirmação, Aguardando) e a lista agrupada por ministério, com a situação sempre em palavras. Quem chegou, no horário ou depois, tem o marcador verde; os demais, o cinza. Não há vermelho nem mapa. A tela se atualiza sozinha: assina o Supabase Realtime em `itens_escala` e também consulta o banco a cada 30 segundos, então o Realtime é um ganho e não uma exigência. Só inclusões e alterações são assinadas: o Realtime não filtra exclusões por igreja, e um item apagado some na consulta seguinte. De quem está a caminho, o administrador e o líder do ministério (se a igreja permitir em Regras de chegada) leem "a cerca de 300 m do local", "a cerca de 2,4 km do local" ou "a cerca de 2 km do local". A consulta lê só "a caminho".

Painel (rota `/indicadores`) e Relatórios (rota `/relatorios`, que substitui a antiga Participação; `/relatorio` redireciona): mesmos filtros nas duas telas. Período com atalhos (mês atual, mês passado, ano atual, últimos 12 meses, que é o padrão), unidade da estrutura (inclui tudo o que está abaixo dela), ministério, tipo de evento, tipo de escala, local e função. O líder só vê nos filtros o que está no escopo dele. Definições (`src/shared/indicadores.ts`): escalados são as escalas do período que já começaram; no horário, depois do início, longe do local (tocou em Cheguei fora do raio e não confirmou depois) e sem confirmação, cada um com o percentual sobre os escalados, arredondado sem casas, e "sem dados" quando não há escalados. Escalas futuras entram só em "A acontecer".

- Painel: cartões de indicadores, evolução (por semana até 92 dias, por mês acima disso) e barras empilhadas por ministério, tipo de evento, tipo de escala, função e local. Gráficos em SVG próprio, com a tabela equivalente em "Ver tabela".
- Relatórios: Chegada (por evento e horário, com a hora da chegada e, para quem a regra da igreja permite, a distância aproximada lida só pela visão `registros_visiveis`), Volume (por mês e por ano), Por tipo de evento, Por tipo de escala, Por ministério (com a unidade acima), Por função, Por local e Por pessoa. Filtro extra de pessoa.
- Exportação nas duas telas: PDF A4 (jspdf e jspdf-autotable), Excel com uma aba por relatório (exceljs) e PowerPoint 16:9 com gráficos nativos e tabelas de até 12 linhas por slide (pptxgenjs). As bibliotecas carregam só no clique e ficam fora do cache do celular. Nome: `painel-<igreja>-<de>-a-<ate>.<ext>`. Sem coordenadas e sem e-mails.
- Totais além do prazo de guarda (migração `0016_totais.sql`): antes de apagar, a limpeza diária soma em `checkin.totais_mensais` os itens que vai apagar, por mês (no fuso da igreja), ministério, tipo de evento, tipo de escala, local e função, sem nomes de pessoas. Admin e consulta leem os totais da igreja; o líder, os do seu escopo. O painel soma os totais na evolução e no Volume e avisa quando o período tem meses só com totais.

As leituras são feitas em páginas de 1000 linhas e supõem que o `max_rows` do PostgREST seja 1000 ou mais (guia `docs/publicacao.md`, passo 12). A agregação é feita no navegador.

## Dono da plataforma

Cria igrejas (nome, cidade, fuso e e-mail do administrador), ativa e desativa, e convida outro administrador quando o e-mail foi digitado errado. Em Números vê só contagens por igreja: pessoas ativas, escalas e chegadas dos últimos 30 dias (uma por escala com chegada confirmada; toques de longe não contam). No app não lê pessoas, escalas, registros nem localização, e o único e-mail que conhece é o que ele mesmo digitou.

O e-mail do dono nunca pode ser membro de uma igreja. O banco recusa esse e-mail ao criar a igreja e ao convidar administrador, e `vincular_pessoa` não liga vínculo a ele. Quem é dono precisa de outra conta Google para administrar a própria igreja. Todo administrador que o dono acrescenta fica registrado no Registro da igreja.

## Guarda de dados e rotinas agendadas

A limpeza diária também mora no banco (migração `0010_guarda.sql`), sem função na Netlify. O `pg_cron` roda `checkin.limpar_registros()` todos os dias às 06:00 UTC (03:00 em Brasília). Para cada igreja, com a guarda em meses das regras (12 quando a igreja não gravou regras), a função apaga os registros e as escalas que terminaram antes do prazo, os eventos antigos que ficaram sem escala e o registro de ações antigo. Antes de apagar, soma as escalas que vão sair em `checkin.totais_mensais` (migração `0016_totais.sql`, sem nomes de pessoas). Pessoas, aceites de termo, locais e ministérios nunca são apagados por ela. Igreja desativada também é limpa. A função devolve o total de linhas apagadas. O corte é calculado em UTC.

### Conferir que as duas rotinas existem

No SQL Editor do Supabase, com a extensão `pg_cron` ativa:

```sql
select jobname, schedule from cron.job;
```

Devem aparecer duas linhas: `checkin-avisos` com `* * * * *` e `checkin-limpeza` com `0 6 * * *`. Para ver as últimas execuções:

```sql
select jobname, status, return_message, start_time
  from cron.job_run_details d join cron.job j using (jobid)
 order by start_time desc limit 10;
```

### Rodar a limpeza à mão

No SQL Editor, que roda com o papel dono do banco:

```sql
select checkin.limpar_registros();
```

O resultado é quantas linhas foram apagadas. Rodar de novo em seguida devolve 0. Dá para simular outra data, por exemplo ver o que seria apagado daqui a seis meses, dentro de uma transação que se desfaz:

```sql
begin;
select checkin.limpar_registros(now() + interval '6 months');
rollback;
```

A função não é executável por `anon` nem por `authenticated`. Só o dono do banco e a `service_role` a chamam. Se o `pg_cron` não estiver disponível, a migração segue sem agendar. Chame a função de outro agendador com a chave de serviço (`rpc('limpar_registros')`) uma vez por dia.

## Privacidade

O que o código faz, sem promessas além disso.

- Quando a localização é lida: só no toque em Cheguei, dentro da janela da escala. Não há leitura em segundo plano, ao abrir o app nem em Estou saindo.
- O que é enviado: a leitura (latitude, longitude e precisão) vai à função `checkin` a cada toque em Cheguei. A função calcula a distância, descarta a leitura e não a escreve em log.
- O que é guardado: a situação e a hora. Só quando a pessoa tocou antes de chegar (fora do raio) fica também a distância até o local, arredondada aos 100 metros; de quem chegou e das saídas, nenhuma distância (a tabela tem uma restrição que recusa). Nenhuma coordenada é guardada: a tabela `checkin.registros` não tem colunas de coordenadas (migração `0012_chegada.sql`).
- Quem vê se a pessoa chegou e o horário: os administradores da igreja, o líder do ministério do item e o perfil Consulta da igreja (só leitura).
- Quem vê a distância de quem ainda não chegou: o administrador da igreja e o líder do ministério do item, na medida do que a igreja permitir em Regras de chegada (padrão: os dois). A consulta e o próprio voluntário não a veem, porque a visão `registros_visiveis` a devolve nula e os clientes não leem a coluna `distancia_m` direto da tabela. O dono da plataforma também não.
- O dono da plataforma vê só contagens e a lista de igrejas. Não vê pessoas, escalas, registros nem localização.
- Por quanto tempo: o prazo de guarda da igreja, 12 meses por padrão. Todo dia às 06:00 UTC o banco apaga registros e escalas que terminaram antes do prazo, além de eventos antigos sem escala e do registro de ações antigo.
- Consentimento: antes de avisar a primeira chegada o voluntário aceita um termo, com data e versão registradas. Pode revogar no Perfil. A revogação bloqueia novos avisos de chegada e mantém o histórico até o fim do prazo de guarda. Recusar não gera punição.
- Mapa: só a tela Locais, do administrador, tem mapa. Ela carrega as imagens do OpenStreetMap (`tile.openstreetmap.org`) para marcar o ponto do local. Esse serviço recebe a região do local mostrado e o endereço de rede de quem abre a tela, e nenhum dado de voluntário.
- Quem administra o projeto Supabase tem acesso técnico ao banco (situações, horários e distâncias; não há coordenadas de voluntários). Isso é um compromisso de organização, e precisa constar na política de privacidade da plataforma.
- O texto do termo ainda está em validação jurídica (ver `docs/publicacao.md`, passo 12, item 9).

## Custo no Netlify (conferido em 2026-12-05)

Decisão da Task 8: o relógio dos avisos fica no banco (`pg_cron`) e a Netlify só roda a função quando há aviso a enviar. A rotina por minuto na Netlify foi descartada pelo custo.

- O plano gratuito atual é baseado em créditos: 300 créditos por mês, com limite rígido e sem recarga automática. Fonte: https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans/
- Funções (inclusive agendadas e em segundo plano) são cobradas por computação: 1 GB-hora custa 10 créditos, com 1024 MB de memória por padrão. Não há preço por invocação. Fonte: https://docs.netlify.com/build/functions/usage-and-billing/
- Uma função a cada minuto seriam cerca de 43.200 execuções por mês (estimativa de 12 GB-horas, ou 120 créditos, se cada uma durasse 1 segundo a 1 GB), dividindo os créditos com o tráfego do site (10.000 requisições custam 2 créditos). Chamada só quando há aviso, o consumo é uma fração disso.
- A conferir: a duração real da função `enviar-avisos` precisa ser medida no piloto (Netlify, Logs, Functions).
