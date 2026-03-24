import path from 'node:path';
import sqlite3 from 'sqlite3';

sqlite3.verbose();

const dbPath = path.join(process.cwd(), 'data.sqlite');
const db = new sqlite3.Database(dbPath);

let initialized = false;

export function initDb() {
  if (initialized) return;

  db.serialize(() => {
    db.run(`
      CREATE TABLE IF NOT EXISTS creative_sessions (
        id TEXT PRIMARY KEY,
        child_name TEXT NOT NULL,
        title TEXT,
        summary TEXT,
        status TEXT NOT NULL DEFAULT 'active',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY,
        context_id TEXT NOT NULL,
        role TEXT NOT NULL,
        type TEXT NOT NULL,
        raw_text TEXT,
        transcript TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (context_id) REFERENCES creative_sessions(id)
      )
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS generated_items (
        id TEXT PRIMARY KEY,
        context_id TEXT NOT NULL,
        source_message_id TEXT,
        title TEXT,
        spark_summary TEXT,
        seed_card_json TEXT,
        micro_story TEXT,
        parent_questions_json TEXT,
        universe_hints_json TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (context_id) REFERENCES creative_sessions(id)
      )
    `);

    db.run(`ALTER TABLE generated_items ADD COLUMN universe_hints_json TEXT`, () => {});
  });

  initialized = true;
}

export function getDb() {
  initDb();
  return db;
}

export function run(sql: string, params: unknown[] = []) {
  const db = getDb();
  return new Promise<{ lastID: number; changes: number }>((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

export function get<T = unknown>(sql: string, params: unknown[] = []) {
  const db = getDb();
  return new Promise<T | undefined>((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row as T | undefined);
    });
  });
}

export function all<T = unknown>(sql: string, params: unknown[] = []) {
  const db = getDb();
  return new Promise<T[]>((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows as T[]);
    });
  });
}
