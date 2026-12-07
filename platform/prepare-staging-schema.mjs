import { mkdir, readFile, readdir, writeFile } from "node:fs/promises"

const baseMigrations = new URL("../backend/migrations/app/", import.meta.url)
const edgeMigrations = new URL("../supabase/migrations/", import.meta.url)
const output = new URL("./output/", import.meta.url)

const statements = [
  "begin",
  `do $$ begin
    if to_regclass('public."Product"') is not null then
      raise exception 'La preparación de pruebas requiere una base nueva';
    end if;
    if not exists (select from pg_roles where rolname = 'vc_runtime') then
      create role vc_runtime nologin;
    end if;
  end $$`,
]

for (const migration of (await readdir(baseMigrations)).filter((name) => /^\d/.test(name)).sort()) {
  const operations = JSON.parse(await readFile(new URL(`${migration}/ops.json`, baseMigrations), "utf8"))
  for (const statement of operations.flatMap(({ execute }) => execute)) {
    if (statement.params?.length) throw new Error(`La migración ${migration} requiere parámetros`)
    statements.push(statement.sql)
  }
}

statements.push(await readFile(new URL("../backend/sql/20261114_access.sql", import.meta.url), "utf8"))
for (const migration of (await readdir(edgeMigrations)).filter((name) => name.endsWith(".sql")).sort()) {
  statements.push(await readFile(new URL(migration, edgeMigrations), "utf8"))
}

statements.push(`insert into public."BusinessConfig" (id, "businessName", whatsapp, "warrantyDays", "noticesJson", "updatedAt")
  values ('default', 'Alexxziño Store (Pruebas)', '520000000000', 30, '[]', now())`)
statements.push("commit")

await mkdir(output, { recursive: true })
await writeFile(new URL("staging-schema.sql", output), statements.join(";\n\n") + ";\n")
console.log("Esquema y configuración ficticia preparados en platform/output/staging-schema.sql")
