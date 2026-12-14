#!/bin/sh
# Creates the application role WITHOUT superuser rights, so that PostgreSQL
# row level security (tenant isolation, section 7.2) also applies to the app.
set -e
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres <<SQL
CREATE ROLE "${GESDOC_DB_USER}" LOGIN PASSWORD '${GESDOC_DB_PASSWORD}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
CREATE DATABASE "${GESDOC_DB_NAME}" OWNER "${GESDOC_DB_USER}";
SQL
