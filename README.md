# Check-in de Escalas

Aplicativo de check-in de voluntários por localização, para igrejas. Piloto: Transforme.

Stack: Vite, React 18, TypeScript, Vitest, Playwright, Supabase (esquema `checkin`) e Netlify. Somente planos gratuitos.

## Comandos

- `npm run dev`: servidor de desenvolvimento em http://localhost:5173
- `npm test`: roda o Vitest uma vez
- `npx playwright test`: testes de ponta a ponta (sobem o Vite sozinhos, só Chromium)
- `npm run build`: confere tipos e gera `dist`
- `npm run typecheck`: confere tipos do app, dos testes e das funções Netlify
- `npm run test:db`: migrações e testes pgTAP num Postgres 16 descartável

Se o Chromium do Playwright não puder ser baixado, aponte para um Chrome instalado:
`PLAYWRIGHT_CHROME_PATH=/usr/bin/google-chrome npx playwright test`.

## Variáveis de ambiente

- `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`: projeto Supabase. Com a URL vazia, o app abre em modo demonstração.
- `VITE_NOME_APP`: nome do produto (padrão "Check-in de Escalas").
- `/?demo=1` força o modo demonstração mesmo com o Supabase configurado.
- `VITE_VAPID_PUBLIC_KEY`: chave pública dos avisos no celular (seção Avisos). Sem ela o app não oferece ativar avisos.
- Só nas funções Netlify (nunca com prefixo `VITE_`): `SUPABASE_SERVICE_ROLE_KEY` (chave de serviço, usada para gravar check-in e check-out) e, para os avisos, `AVISOS_SEGREDO`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` e `VAPID_SUBJECT` (seção Avisos). A URL e a chave anônima vêm de `SUPABASE_URL` e `SUPABASE_ANON_KEY` ou, se ausentes, das variáveis `VITE_` acima.

## Avisos

O celular avisa o voluntário quando a janela de check-in abre e na hora do check-out. Tudo cabe nos planos gratuitos.

### Como funciona

1. O relógio mora no banco: o `pg_cron` roda `checkin.tique_avisos()` a cada minuto (migração `0007_avisos.sql`). Essa função vira as situações vencidas (entrada sem resposta fica `sem_resposta` quando a janela fecha; saída sem confirmação fica `nao_confirmada` em fim mais 60 minutos) e consulta `checkin.avisos_a_enviar()`.
2. Só se há aviso devido, o banco chama uma vez, com `pg_net`, a função Netlify `enviar-avisos`, mandando o segredo no cabeçalho `x-avisos-segredo`. Sem aviso devido, a Netlify não é acionada.
3. A função (`netlify/functions/enviar-avisos.ts`, lógica em `src/servidor/avisos.ts`) confere o segredo, pede ao banco a lista de avisos devidos (`avisos_a_enviar`, a mesma regra de `selecionarAvisos`), carrega os detalhes em lotes de 100, reivindica cada aviso no banco (nunca sai duas vezes, mesmo com duas chamadas ao mesmo tempo) e envia a notificação a todos os aparelhos da pessoa com a biblioteca `web-push`. Aparelho que responde 404 ou 410 é apagado. A resposta traz só `{ enviados, falhas, inscricoes_removidas }`.
4. O app (`src/sw.ts`, `src/cliente/avisos.ts`) é um PWA: o service worker mostra a notificação e, ao tocar, abre o app em `/?item=<id>&acao=entrada` ou `saida`. A permissão de notificação só é pedida quando a pessoa toca em Ativar avisos (Perfil ou cartão em Início), nunca ao abrir a página.
5. O aparelho é de quem está logado nele agora: `checkin.salvar_inscricao` regrava o endereço no nome de quem entrou por último (só se apresentar as mesmas chaves do aparelho; o dono atual pode trocá-las), o app desliga os avisos ao tocar em Sair, e `checkin.remover_inscricao` só apaga o do próprio usuário. O app não insere mais direto em `inscricoes_push`.

### Variáveis de ambiente

| Variável | Onde | Para quê |
| --- | --- | --- |
| `VITE_VAPID_PUBLIC_KEY` | Netlify (build) | chave pública que o navegador usa para assinar |
| `VAPID_PUBLIC_KEY` | Netlify (funções) | a mesma chave pública |
| `VAPID_PRIVATE_KEY` | Netlify (funções) | chave privada, nunca com prefixo `VITE_` |
| `VAPID_SUBJECT` | Netlify (funções) | contato do servidor, por exemplo `mailto:contato@exemplo.com` |
| `AVISOS_SEGREDO` | Netlify (funções) | segredo que o banco manda em `x-avisos-segredo`; sem ele a função recusa tudo |

Gerar as chaves VAPID (uma vez por produto):

```
npx web-push generate-vapid-keys
```

Gerar o segredo: `openssl rand -hex 32`.

### Ligar o banco à função

Depois de aplicar a migração 0007 e publicar o site com as variáveis acima, rode no SQL Editor do Supabase (troque o endereço e use o mesmo valor de `AVISOS_SEGREDO`):

```sql
insert into checkin.config_interna (chave, valor) values
  ('url_enviar_avisos', 'https://SEU-SITE.netlify.app/.netlify/functions/enviar-avisos'),
  ('segredo_avisos', 'COLE-AQUI-O-MESMO-VALOR-DE-AVISOS_SEGREDO')
on conflict (chave) do update set valor = excluded.valor;
```

A tabela `checkin.config_interna` não é lida por nenhum papel de cliente. Enquanto as duas linhas não existem, o tique só vira as situações e não chama a função.

### Conferir `pg_cron` e `pg_net`

No Supabase, Database, Extensions: `pg_cron` e `pg_net` precisam estar ativas (a migração tenta ativar e segue em frente se não conseguir). Para conferir:

```sql
select extname from pg_extension where extname in ('pg_cron', 'pg_net');
select jobname, schedule, active from cron.job where jobname = 'checkin-avisos';
select status, return_message, start_time from cron.job_run_details order by start_time desc limit 5;
select status_code, error_msg, created from net._http_response order by created desc limit 5;
```

A primeira consulta deve devolver as duas, a segunda a linha `checkin-avisos` ativa, e a quarta mostra `200` quando a função respondeu.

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

As situações vencidas também precisam de relógio: rode `grant execute on function checkin.virar_situacoes(timestamptz) to service_role;` e chame `virar_situacoes` pelo mesmo agendador com a chave de serviço (`rpc` no esquema `checkin`).

Aviso de custo: no plano gratuito da Netlify (por créditos) uma função a cada minuto são cerca de 43.200 execuções por mês e divide os créditos com o tráfego do site. Por isso o caminho recomendado é o `pg_cron`, que chama a função só quando há aviso. Com a alternativa, prefira intervalos de 5 minutos ou mais e confira o consumo no painel; o aviso de entrada tolera atraso (vale até o fechamento da janela), o de saída vale até 59 minutos depois do fim.

### O que os testes automáticos não cobrem (conferir no piloto)

Não dá para testar aqui a entrega real de push (serviço do Google ou da Apple, aparelho de verdade). Roteiro manual no piloto:

1. Publicar o site com as variáveis e inserir as duas linhas em `checkin.config_interna`.
2. Android (Chrome): abrir o site, entrar, Perfil, Ativar avisos, permitir. Escalar a pessoa num item que começa em uns 12 minutos. Dez minutos antes do início o celular deve mostrar "Hora do check-in". Tocar abre o app com o botão de check-in em destaque.
3. iPhone (iOS 16.4 ou mais novo): abrir no Safari, Compartilhar, Adicionar à Tela de Início, abrir pelo ícone novo, Perfil, Ativar avisos. Repetir o teste do passo 2.
4. No fim do item (com presença registrada), conferir "Hora do check-out" e, tocando, o botão Encerrar em destaque.
5. Em `net._http_response` conferir o código 200 e, nos logs da função `enviar-avisos`, que não há dado pessoal.
6. Entrar com outra pessoa no mesmo aparelho e confirmar que o aviso passa a ir só para ela.

## Guarda de dados e rotinas agendadas

A limpeza diária também mora no banco (migração `0010_guarda.sql`), sem função na Netlify: o `pg_cron` roda `checkin.limpar_registros()` todos os dias às 06:00 UTC (03:00 em Brasília). Para cada igreja, com a guarda em meses das regras (12 quando a igreja não gravou regras), a função apaga os registros e as escalas que terminaram antes do prazo, os eventos antigos que ficaram sem escala e o registro de ações antigo. Pessoas, aceites de termo, locais e ministérios nunca são apagados por ela. Igreja desativada também é limpa. A função devolve o total de linhas apagadas.

### Conferir que as duas rotinas existem

Depois de aplicar as migrações, no SQL Editor do Supabase (a extensão `pg_cron` precisa estar ativa, ver a seção Avisos):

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

No SQL Editor (que roda com o papel dono do banco):

```sql
select checkin.limpar_registros();
```

O resultado é quantas linhas foram apagadas; rodar de novo em seguida devolve 0. Dá para simular outra data, por exemplo ver o que seria apagado daqui a seis meses, dentro de uma transação que se desfaz:

```sql
begin;
select checkin.limpar_registros(now() + interval '6 months');
rollback;
```

A função não é executável por `anon` nem por `authenticated` (nenhum cliente a chama); só o dono do banco e a `service_role`. Se o `pg_cron` não estiver disponível, a migração segue sem agendar: chame a função de outro agendador com a chave de serviço (`rpc('limpar_registros')`) uma vez por dia.

## Custo no Netlify (conferido em 2026-12-05)

Decisão da Task 8: o relógio dos avisos fica no banco (`pg_cron`) e a Netlify só roda a função quando há aviso a enviar. A rotina por minuto na Netlify foi descartada pelo custo.

- O plano gratuito atual é baseado em créditos: 300 créditos por mês, com limite rígido e sem recarga automática. Fonte: https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans/
- Funções (inclusive agendadas e em segundo plano) são cobradas por computação: 1 GB-hora custa 10 créditos, com 1024 MB de memória por padrão. Não há preço por invocação. Fonte: https://docs.netlify.com/build/functions/usage-and-billing/
- Uma função a cada minuto seriam cerca de 43.200 execuções por mês (estimativa de 12 GB-horas, ou 120 créditos, se cada uma durasse 1 segundo a 1 GB), dividindo os créditos com o tráfego do site (10.000 requisições custam 2 créditos). Chamada só quando há aviso, o consumo é uma fração disso. A duração real da função `enviar-avisos` precisa ser medida no piloto.
