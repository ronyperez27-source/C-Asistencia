# Migraciones de base de datos

Las migraciones son idempotentes: pueden ejecutarse varias veces sin recrear
tablas ni perder datos.

## SQL Server (desarrollo / `AsistenciaDB`)

```powershell
docker cp backend/migrations/002_add_leida_alertas_ausencia.sql c-asistencia-db:/tmp/002.sql
docker exec c-asistencia-db /opt/mssql-tools18/bin/sqlcmd `
  -S localhost -U sa -P "$env:MSSQL_SA_PASSWORD" -C -d AsistenciaDB -b -i /tmp/002.sql
```

## PostgreSQL (Render / Neon)

```bash
psql "$DATABASE_URL" -f backend/migrations/002_add_leida_alertas_ausencia_postgres.sql
```

> El backend no ejecuta migraciones automáticamente. Tras desplegar un cambio
> de esquema, aplica el archivo correspondiente antes de reiniciar el servicio.
