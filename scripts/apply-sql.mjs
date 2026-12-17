/**
 * Applica le migrazioni in sql/ non ancora eseguite, in ordine di nome, una volta sola.
 * Gira a ogni avvio del container (vedi Dockerfile) e a mano con `npm run db:apply`.
 * I file già applicati sono registrati nella tabella schema_migrations.
 */
import fs from "node:fs";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import mysql from "mysql2/promise";

const LOCK_NAME = "desy_nails_migrations";
const LOCK_TIMEOUT_S = 60;
const CONNECT_ATTEMPTS = 10;
const CONNECT_DELAY_MS = 3000;
/** Dati iniziali: su un database già in uso farebbero ricomparire servizi e prodotti eliminati. */
const SEED_FILES = ["002_seed.sql", "003_products.sql"];
const RETRYABLE = new Set(["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "ETIMEDOUT", "ECONNRESET"]);

function loadEnv(file) {
  try {
    for (const line of fs.readFileSync(file, "utf8").split("\n")) {
      const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (match) {
        process.env[match[1]] = match[2];
      }
    }
  } catch {
    // file assente
  }
}

loadEnv(path.resolve(process.cwd(), ".env"));
loadEnv(path.resolve(process.cwd(), ".env.local"));

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("[migrazioni] DATABASE_URL mancante: impostalo e riprova.");
  process.exit(1);
}

async function createDatabase() {
  const adminUrl = new URL(databaseUrl);
  const dbName = decodeURIComponent(adminUrl.pathname.replace(/^\//, ""));
  adminUrl.pathname = "/";
  const admin = await mysql.createConnection({ uri: adminUrl.toString() });
  try {
    await admin.query(
      `CREATE DATABASE IF NOT EXISTS ${admin.escapeId(dbName)} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
    );
  } finally {
    await admin.end();
  }
}

/** Si collega al database; lo crea se non esiste e aspetta se MySQL non è ancora pronto. */
async function connect() {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await mysql.createConnection({ uri: databaseUrl, multipleStatements: true });
    } catch (error) {
      if (attempt >= CONNECT_ATTEMPTS) throw error;
      if (error.code === "ER_BAD_DB_ERROR") {
        await createDatabase();
      } else if (RETRYABLE.has(error.code)) {
        console.warn(`[migrazioni] database non raggiungibile (${error.code}), riprovo…`);
        await sleep(CONNECT_DELAY_MS);
      } else {
        throw error;
      }
    }
  }
}

async function tableExists(connection, table) {
  const [rows] = await connection.query(
    "SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?",
    [table],
  );
  return rows.length > 0;
}

async function migrate(connection) {
  const sqlDir = path.resolve(process.cwd(), "sql");
  const files = fs
    .readdirSync(sqlDir)
    .filter((file) => file.endsWith(".sql"))
    .sort();

  // Database creato prima del registro: i dati iniziali ci sono già stati.
  const skipSeed =
    !(await tableExists(connection, "schema_migrations")) && (await tableExists(connection, "services"));
  await connection.query(
    `CREATE TABLE IF NOT EXISTS schema_migrations (
      name VARCHAR(255) PRIMARY KEY,
      applied_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  );
  const markApplied = (file) => connection.query("INSERT INTO schema_migrations (name) VALUES (?)", [file]);
  if (skipSeed) {
    for (const file of SEED_FILES) await markApplied(file);
  }

  const [rows] = await connection.query("SELECT name FROM schema_migrations");
  const applied = new Set(rows.map((row) => row.name));
  const pending = files.filter((file) => !applied.has(file));
  for (const file of pending) {
    console.log(`[migrazioni] applico ${file}…`);
    await connection.query(fs.readFileSync(path.join(sqlDir, file), "utf8"));
    await markApplied(file);
  }
  console.log(
    pending.length > 0 ? `[migrazioni] applicate: ${pending.length}.` : "[migrazioni] database già aggiornato.",
  );
}

let connection;
try {
  connection = await connect();
  // Con più container in avvio insieme, uno solo applica le migrazioni.
  const [[lock]] = await connection.query("SELECT GET_LOCK(?, ?) AS ok", [LOCK_NAME, LOCK_TIMEOUT_S]);
  if (lock.ok !== 1) throw new Error("un'altra migrazione è ancora in corso");
  await migrate(connection);
} catch (error) {
  console.error("[migrazioni] ERRORE:", error);
  process.exitCode = 1;
} finally {
  // La chiusura della connessione rilascia anche il lock.
  await connection?.end().catch(() => {});
}
