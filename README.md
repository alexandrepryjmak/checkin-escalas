# Check-in de Escalas

Aplicativo web de check-in de voluntários por localização, para igrejas. O líder abre o painel e vê quem chegou, quem atrasou, quem está em outro lugar e quem não respondeu. O piloto é na Transforme. As outras igrejas entram por convite do dono da plataforma.

Stack: Vite, React 18, TypeScript, Supabase (esquema `checkin`) e Netlify. Somente planos gratuitos.

## Arquitetura

O app é um PWA em React que fala direto com o Supabase para ler e para gravar o cadastro, com a segurança por linha do banco decidindo quem vê e altera o quê. As gravações de check-in e check-out passam por uma função Netlify (`netlify/functions/checkin.ts`), que confere o token do usuário e usa a chave de serviço, porque nenhum cliente grava em `registros`. O relógio dos avisos e a limpeza diária rodam dentro do banco, com `pg_cron`. Quando há aviso devido, o banco chama a função Netlify `enviar-avisos`, que manda a notificação com Web Push. As regras ficam em `src/shared` (usadas pelo app e pelo servidor), a lógica das funções em `src/servidor` e o banco em `supabase/migrations`. O projeto Supabase é compartilhado com outros apps, por isso tudo mora no esquema `checkin`.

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

Cinco perfis, com menus próprios: dono da plataforma, administrador da igreja, líder de ministério, consulta e voluntário. O login é só com conta Google, e o banco impõe isso: dono e vínculos são reconhecidos pelo e-mail da identidade Google (`checkin.email_google()`), nunca pelo e-mail do token, então uma conta de e-mail e senha do mesmo projeto não ganha acesso. A pessoa entra se o e-mail da conta estiver cadastrado em Pessoas de alguma igreja ativa. Ao entrar, `checkin.vincular_pessoa()` liga a conta ao cadastro. Quem tem vínculo em mais de uma igreja escolhe a igreja no app. Quem tem perfil de gestão também pode ser escalado: o item Minhas escalas, no menu de administrador, líder e consulta, abre a mesma tela de check-in do voluntário.

- Voluntário: Início, Histórico e Perfil.
- Líder: Painel, Escalas, Relatório e Minhas escalas. Vê só os ministérios que lidera.
- Consulta: Painel e Relatório da igreja toda, sem edição, mais Minhas escalas.
- Administrador: tudo do líder para a igreja toda, mais Configurações.
- Dono da plataforma: Igrejas e Números.

Igreja desativada não dá acesso a ninguém. Uma pessoa nunca é apagada pelo app, só desativada, e a igreja nunca fica sem administrador ativo.

## Configurações

Área do administrador, com seis seções.

- Locais: nome, endereço, ponto no mapa (Leaflet com OpenStreetMap) e raio em metros. O padrão é 100.
- Ministérios: nomes editáveis, únicos na igreja.
- Pessoas: nome, e-mail Google, perfil e ministérios. Desativar mantém o histórico. Há importação de várias pessoas por planilha (exceljs), que pula e-mails já cadastrados.
- Regras de check-in: aviso 10 minutos antes do início, janela abre 30 minutos antes, tolerância de atraso de 15 minutos, janela fecha 60 minutos depois, raio padrão de 100 metros, guarda de 12 meses e quem vê o local exato (administrador e líder por padrão). A regra de coletar a localização só no toque não é configurável.
- Guarda de dados: prazo em meses.
- Registro: quem cadastrou, alterou ou apagou o quê.

## Escalas

Cada item liga uma pessoa a um local, com data, início e fim, dentro de um evento. A escala pode repetir toda semana por até 12 semanas e pode terminar no dia seguinte. A mesma pessoa pode ter vários itens no mesmo dia, em locais diferentes, mas o banco recusa o mesmo evento, local e início repetido para a mesma pessoa. O administrador escala qualquer pessoa. O líder escala só no ministério que lidera e só pessoas ligadas a ele.

Escala que já começou não pode ser alterada nem apagada pelo app. Ela conta como iniciada quando a janela de check-in abre ou quando já há presença. Evento com histórico também não pode ser apagado.

## Check-in

O voluntário vê as próprias escalas em Início. Na janela de check-in, toca em Fazer check-in e o app lê a localização uma vez. A leitura vai à função `checkin`, que decide:

- Dentro do raio, até o fim da tolerância: presente. Depois da tolerância: atrasado. A imprecisão da leitura, até 150 metros, é descontada a favor do voluntário.
- Fora do raio: fora do local, com as coordenadas daquele instante. O voluntário pode tentar de novo ao chegar, enquanto a janela estiver aberta.
- Sem toque até o fechamento da janela: sem resposta.
- Check-out: o aviso na hora do fim leva ao botão Encerrar, que também pode ser tocado antes do fim (encerrada antes). Sem toque, até uma hora depois do fim: não confirmado.

Regras do servidor: o termo de consentimento vigente é exigido só no check-in. O check-out não lê localização e funciona mesmo depois de revogar o termo. Dois toques seguidos ou em dois aparelhos geram um registro só, pela gravação atômica em `registrar_entrada` e `registrar_saida`. O app não oferece check-out por detecção de saída do raio, porque isso exigiria uma segunda leitura de localização. Localização negada mostra as instruções para Android (Chrome) e iPhone (Safari).

## Avisos

O celular avisa o voluntário quando a janela de check-in abre e na hora do check-out. Tudo cabe nos planos gratuitos.

### Como funciona

1. O relógio mora no banco. O `pg_cron` roda `checkin.tique_avisos()` a cada minuto (migração `0007_avisos.sql`). Essa função vira as situações vencidas (entrada sem resposta fica `sem_resposta` quando a janela fecha e saída sem confirmação fica `nao_confirmada` uma hora depois do fim) e consulta `checkin.avisos_a_enviar()`.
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

Aviso de custo: no plano gratuito da Netlify (por créditos), uma função a cada minuto são cerca de 43.200 execuções por mês e divide os créditos com o tráfego do site. Por isso o caminho recomendado é o `pg_cron`, que chama a função só quando há aviso. Com a alternativa, prefira intervalos de 5 minutos ou mais e confira o consumo no painel. O aviso de entrada tolera atraso, pois vale até o fechamento da janela. O de saída vale até 59 minutos depois do fim.

### A conferir (não dá para testar sem aparelho real)

Não dá para testar sem celular de verdade a entrega real de push (serviço do Google ou da Apple). O roteiro está em `docs/roteiro-piloto.md`. Ficam a conferir: entrega real do aviso no Android e no iPhone instalado, toque no aviso abrindo a escala certa, `pg_cron` e `pg_net` no projeto real, a duração da função `enviar-avisos` e a fila `net.http_request_queue` fechada aos papéis de cliente (guia `docs/publicacao.md`, passo 12).

## Painel e relatório

Painel: o líder, a consulta e o administrador escolhem uma data e, havendo mais de uma ocorrência no dia, a ocorrência. Veem os contadores (presentes, atrasados, fora do local, sem resposta, aguardando) e a lista agrupada por ministério, com a situação em palavras, e não só em cor. O painel se atualiza sozinho: assina o Supabase Realtime em `itens_escala` e também consulta o banco a cada 30 segundos, então o Realtime é um ganho e não uma exigência. Líder e administrador veem "ver no mapa" na linha de quem está fora do local, com a distância até o local. A consulta nunca vê o mapa nem coordenadas.

Relatório: período (padrão, 30 dias), ministério e pessoa filtram a tabela de presença por pessoa e o detalhe das escalas. Exporta em Excel (exceljs, carregado só quando se exporta), sem coordenadas. As leituras do relatório e do painel são feitas em páginas de 1000 linhas e supõem que o `max_rows` do PostgREST seja 1000 ou mais (guia `docs/publicacao.md`, passo 12). O líder só vê os ministérios que lidera, no painel e no relatório.

## Dono da plataforma

Cria igrejas (nome, cidade, fuso e e-mail do administrador), ativa e desativa, e convida outro administrador quando o e-mail foi digitado errado. Em Números vê só contagens por igreja: pessoas ativas, escalas e check-ins dos últimos 30 dias. No app não lê pessoas, escalas, registros nem localização, e o único e-mail que conhece é o que ele mesmo digitou.

O e-mail do dono nunca pode ser membro de uma igreja. O banco recusa esse e-mail ao criar a igreja e ao convidar administrador, e `vincular_pessoa` não liga vínculo a ele. Quem é dono precisa de outra conta Google para administrar a própria igreja. Todo administrador que o dono acrescenta fica registrado no Registro da igreja.

## Guarda de dados e rotinas agendadas

A limpeza diária também mora no banco (migração `0010_guarda.sql`), sem função na Netlify. O `pg_cron` roda `checkin.limpar_registros()` todos os dias às 06:00 UTC (03:00 em Brasília). Para cada igreja, com a guarda em meses das regras (12 quando a igreja não gravou regras), a função apaga os registros e as escalas que terminaram antes do prazo, os eventos antigos que ficaram sem escala e o registro de ações antigo. Pessoas, aceites de termo, locais e ministérios nunca são apagados por ela. Igreja desativada também é limpa. A função devolve o total de linhas apagadas. O corte é calculado em UTC.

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

- Quando a localização é lida: só no toque em Fazer check-in, dentro da janela da escala. Não há leitura em segundo plano, ao abrir o app nem no check-out.
- O que é enviado: a leitura (latitude, longitude e precisão) vai à função `checkin` a cada toque de entrada. A função calcula a distância e não escreve coordenadas em log.
- O que é guardado: dentro do raio, só a situação, a hora e a distância aproximada até o local. As coordenadas exatas e a precisão são guardadas apenas quando a pessoa está fora do raio. O banco recusa coordenadas em qualquer outra situação.
- Quem vê as coordenadas: o administrador da igreja e o líder do ministério do item, na medida do que a igreja permitir em Regras (padrão: os dois). A consulta e o próprio voluntário não as veem no app, e os clientes não leem as colunas `lat` e `lng` direto da tabela. O dono da plataforma também não.
- O dono da plataforma vê só contagens e a lista de igrejas. Não vê pessoas, escalas, registros nem localização.
- Por quanto tempo: o prazo de guarda da igreja, 12 meses por padrão. Todo dia às 06:00 UTC o banco apaga registros e escalas que terminaram antes do prazo, além de eventos antigos sem escala e do registro de ações antigo.
- Consentimento: antes do primeiro check-in o voluntário aceita um termo, com data e versão registradas. Pode revogar no Perfil. A revogação bloqueia novos check-ins e mantém o histórico até o fim do prazo de guarda. Recusar não gera punição.
- Mapa: o mapa do painel do líder e o do cadastro de locais carregam as imagens do OpenStreetMap (`tile.openstreetmap.org`). Esse serviço recebe pedidos que revelam a região aproximada do ponto mostrado e o endereço de rede de quem abre o mapa, mas não recebe o nome da pessoa.
- Quem administra o projeto Supabase tem acesso técnico ao banco, inclusive às coordenadas guardadas. Isso é um compromisso de organização, e precisa constar na política de privacidade da plataforma.
- O texto do termo ainda está em validação jurídica (ver `docs/publicacao.md`, passo 12, item 9).

## Custo no Netlify (conferido em 2026-12-05)

Decisão da Task 8: o relógio dos avisos fica no banco (`pg_cron`) e a Netlify só roda a função quando há aviso a enviar. A rotina por minuto na Netlify foi descartada pelo custo.

- O plano gratuito atual é baseado em créditos: 300 créditos por mês, com limite rígido e sem recarga automática. Fonte: https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans/
- Funções (inclusive agendadas e em segundo plano) são cobradas por computação: 1 GB-hora custa 10 créditos, com 1024 MB de memória por padrão. Não há preço por invocação. Fonte: https://docs.netlify.com/build/functions/usage-and-billing/
- Uma função a cada minuto seriam cerca de 43.200 execuções por mês (estimativa de 12 GB-horas, ou 120 créditos, se cada uma durasse 1 segundo a 1 GB), dividindo os créditos com o tráfego do site (10.000 requisições custam 2 créditos). Chamada só quando há aviso, o consumo é uma fração disso.
- A conferir: a duração real da função `enviar-avisos` precisa ser medida no piloto (Netlify, Logs, Functions).
