# Backend Build Run Log

## MCP (`user-postgres`) verification

Tool schema inspected:
- `mcps/user-postgres/tools/query.json` (`query` is read-only SQL)

Commands executed via MCP:
1. `SELECT current_database() AS db, current_schema() AS schema;`
   - result: `trade2help`, `public`
2. `CREATE DATABASE padel_club_v4;`
   - failed: `cannot execute CREATE DATABASE in a read-only transaction`
3. `SELECT datname FROM pg_database WHERE datname IN ('padel_club_v4','padel_shadow_v2');`
   - result: no rows

Conclusion:
- The available MCP server is connected to a different Postgres instance and does not allow write DDL.
- Database/schema provisioning for `apps/api/.env` was completed through Prisma on local `localhost:5432`.

## Local DB provisioning and schema application

Environment:
- `DATABASE_URL=postgresql://postgres:root@localhost:5432/padel_club_v4?schema=public`
- `SHADOW_DATABASE_URL=postgresql://postgres:root@localhost:5432/padel_shadow_v2?schema=public`

Commands executed:
- `npx prisma migrate reset --force` (with explicit user consent)
- `npx prisma db execute --stdin --schema prisma/schema.prisma` (drop/recreate `public`)
- `npx prisma db push --accept-data-loss`
- `npx prisma generate` with `PRISMA_GENERATE_NO_ENGINE=1`
- `npx prisma db execute --file prisma/migrations/20260507175000_canonical_backend_foundation/migration.sql --schema prisma/schema.prisma`
- `npx prisma db execute --file prisma/migrations/20260507175500_reporting_projections/migration.sql --schema prisma/schema.prisma`
- `npm test`
