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
- Só nas funções Netlify (nunca com prefixo `VITE_`): `SUPABASE_SERVICE_ROLE_KEY` (chave de serviço, usada para gravar check-in e check-out). A URL e a chave anônima vêm de `SUPABASE_URL` e `SUPABASE_ANON_KEY` ou, se ausentes, das variáveis `VITE_` acima.

## Limites gratuitos do Netlify (conferido em 2026-12-05)

A rotina de avisos gera cerca de 43.200 invocações por mês (uma por minuto).

- O plano gratuito atual é baseado em créditos: 300 créditos por mês, com limite rígido e sem recarga automática. Fonte: https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans/
- Funções (inclusive agendadas e em segundo plano) são cobradas por computação: 1 GB-hora custa 10 créditos, com 1024 MB de memória por padrão. Não há preço por invocação. Fonte: https://docs.netlify.com/build/functions/usage-and-billing/
- Conta de referência (estimativa, não é número da documentação): 300 créditos equivalem a 30 GB-horas. Com 43.200 execuções de cerca de 1 segundo a 1 GB, seriam cerca de 12 GB-horas (120 créditos) por mês, dentro do limite, mas dividindo os créditos com o tráfego do site (10.000 requisições custam 2 créditos). A duração real da função precisa ser medida na Task 8.
- A documentação consultada não informa o intervalo mínimo de funções agendadas no plano gratuito: A conferir.

Decisão: se na Task 8 a medição de duração ou o intervalo mínimo não couber, usar `pg_cron` com `pg_net` chamando a função.
