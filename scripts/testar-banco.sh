#!/usr/bin/env bash
# Testes do banco sem Docker: sobe um Postgres 16 descartável, aplica os stubs
# do Supabase, as migrações e roda supabase/tests/*.test.sql (pgTAP).
set -uo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PGBIN="${PGBIN:-/usr/lib/postgresql/16/bin}"
TMP="$(mktemp -d /tmp/checkin-banco.XXXXXX)"
DADOS="$TMP/dados"
PORTA="${PORTA:-$(python3 -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1]);s.close()')}"
USUARIO_PG="$(id -un)"

# initdb recusa root: roda como o usuário postgres
como() {
  if [ "$(id -u)" = "0" ]; then runuser -u postgres -- "$@"; else "$@"; fi
}
if [ "$(id -u)" = "0" ]; then
  chown -R postgres "$TMP"
  USUARIO_PG="postgres"
fi

parar() {
  como "$PGBIN/pg_ctl" -D "$DADOS" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$TMP"
}
trap parar EXIT

como "$PGBIN/initdb" -D "$DADOS" -U "$USUARIO_PG" --auth=trust -E UTF8 --locale=C.UTF-8 >"$TMP/initdb.log" 2>&1 \
  || { cat "$TMP/initdb.log"; exit 1; }
como "$PGBIN/pg_ctl" -D "$DADOS" -l "$TMP/pg.log" -o "-p $PORTA -k $TMP -c listen_addresses=''" -w start >/dev/null \
  || { cat "$TMP/pg.log"; exit 1; }

PSQL=(psql -h "$TMP" -p "$PORTA" -U "$USUARIO_PG" -d postgres -X -q -v ON_ERROR_STOP=1)

"${PSQL[@]}" -f "$RAIZ/supabase/tests/_stubs_supabase.sql" >/dev/null || { echo "Falha ao aplicar os stubs"; exit 1; }

if "${PSQL[@]}" -tAc "select 1 from pg_available_extensions where name='pgtap'" | grep -q 1; then
  "${PSQL[@]}" -c "create extension pgtap" >/dev/null || exit 1
  echo "pgTAP: extensão real"
elif [ -f "$RAIZ/supabase/tests/_shim_pgtap.sql" ]; then
  "${PSQL[@]}" -f "$RAIZ/supabase/tests/_shim_pgtap.sql" >/dev/null || exit 1
  echo "pgTAP: shim local"
else
  echo "pgTAP não está instalado (apt-get install postgresql-16-pgtap)"; exit 1
fi

for m in "$RAIZ"/supabase/migrations/*.sql; do
  [ -e "$m" ] || continue
  echo "Migração: $(basename "$m")"
  "${PSQL[@]}" -f "$m" >/dev/null || { echo "FALHA na migração $(basename "$m")"; exit 1; }
done

falhas=0; total=0; arquivos_falhos=()
for t in "$RAIZ"/supabase/tests/*.test.sql; do
  [ -e "$t" ] || continue
  nome="$(basename "$t")"
  saida="$("${PSQL[@]}" -tA -v ON_ERROR_STOP=1 -f "$t" 2>&1)"; rc=$?
  echo "== $nome"
  echo "$saida" | grep -E '^(ok|not ok|#|1\.\.)|ERROR|ERRO' | sed 's/^/   /'
  n_ok=$(echo "$saida" | grep -cE '^ok ')
  n_nok=$(echo "$saida" | grep -cE '^not ok ')
  plano=$(echo "$saida" | grep -oE '^1\.\.[0-9]+' | head -1 | cut -d. -f3)
  total=$((total + n_ok + n_nok))
  if [ $rc -ne 0 ] || [ "$n_nok" -gt 0 ] || [ -z "$plano" ] || [ "$plano" -ne $((n_ok + n_nok)) ]; then
    falhas=$((falhas + n_nok)); [ "$n_nok" -eq 0 ] && falhas=$((falhas + 1))
    arquivos_falhos+=("$nome")
  fi
done

echo
if [ ${#arquivos_falhos[@]} -gt 0 ]; then
  echo "RESULTADO: FALHOU ($total asserções executadas; arquivos com falha: ${arquivos_falhos[*]})"
  exit 1
fi
echo "RESULTADO: PASSOU ($total asserções)"
