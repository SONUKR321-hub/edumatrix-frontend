import { AsyncLocalStorage } from "node:async_hooks";
import { mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import postgres from "postgres";
const local = !process.env.DATABASE_URL;
const directory = resolve(process.env.EDU_DB || ".data/postgres");
if (local && process.env.EDU_DB !== ":memory:")
  mkdirSync(directory, { recursive: true, mode: 0o700 });
const database = local
  ? new PGlite(process.env.EDU_DB === ":memory:" ? undefined : directory)
  : postgres(process.env.DATABASE_URL, { max: 5, prepare: false });
const context = new AsyncLocalStorage();
export async function transaction(fn) {
  const execute = async (client) => {
    const query = async (sql, args = []) =>
      local ? client.query(sql, args) : client.unsafe(sql, args);
    await query("SET LOCAL search_path TO edumatrix, pg_catalog");
    return context.run(query, fn);
  };
  return local ? database.transaction(execute) : database.begin(execute);
}
export async function migrate() {
  const migration = readFileSync("server/schema.sql", "utf8");
  if (local) await database.exec(migration);
  else
    await database.begin(async (tx) => {
      await tx.unsafe(migration);
    });
}
export async function statement(sql, ...args) {
  let n = 0;
  const result = await context.getStore()(
    sql.replace(/\?/g, () => "$" + ++n),
    args,
  );
  const data = local ? result.rows : result;
  for (const row of data) {
    for (const key of ["amount", "n"])
      if (key in row) row[key] = Number(row[key]);
  }
  return { rows: data, changes: local ? result.affectedRows : result.count };
}
export const rows = async (...args) => (await statement(...args)).rows;
export const one = async (...args) => (await rows(...args))[0];
export const closeDatabase = () => (local ? database.close() : database.end());
