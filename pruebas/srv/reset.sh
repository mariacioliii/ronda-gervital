#!/bin/sh
RAIZ=$(cd "$(dirname "$0")/../.." && pwd)
# Base local igual a producción (esquema leído de la base real) + migraciones nuevas. $1 = "cierre" aplica también el cierre.
su postgres -c "psql -q -c 'drop database if exists ronda' -c 'create database ronda'" 2>&1 | grep -v NOTICE
su postgres -c "psql -q -d ronda -c \"do \\\$\\\$ begin create role anon nologin; create role authenticated nologin; create role service_role nologin; exception when others then null; end \\\$\\\$\"" 2>&1 | grep -v NOTICE
su postgres -c "psql -q -v ON_ERROR_STOP=1 -d ronda -f $RAIZ/supabase/pruebas/produccion-esquema.sql" 2>&1 | grep -v NOTICE
[ "$1" = "solo-prod" ] && exit 0
su postgres -c "psql -q -v ON_ERROR_STOP=1 -d ronda -f $RAIZ/supabase/migrations/20261208_registros_seguros.sql" 2>&1 | grep -v NOTICE
[ "$2" = "sin-revision" ] || su postgres -c "psql -q -v ON_ERROR_STOP=1 -d ronda -f $RAIZ/supabase/migrations/20261216_revision_final.sql" 2>&1 | grep -v NOTICE
[ "$1" = "cierre" ] && su postgres -c "psql -q -v ON_ERROR_STOP=1 -d ronda -f $RAIZ/supabase/migrations/20261209_cierre_funciones_viejas.sql" 2>&1 | grep -v NOTICE
true
