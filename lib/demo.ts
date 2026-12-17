import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { sampleQr, terms } from "./sample";

const minute = 60_000;
const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const token = () => randomBytes(32).toString("base64url");

let connection: DatabaseSync | undefined;

function database() {
  if (connection) return connection;
  const path = resolve(/*turbopackIgnore: true*/ process.env.HOMETAP_DB_PATH || ".hometap/demo.sqlite");
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS requests (
      id TEXT PRIMARY KEY,
      pay_token TEXT NOT NULL UNIQUE,
      status_token TEXT NOT NULL UNIQUE,
      expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS quotes (
      id TEXT PRIMARY KEY,
      request_id TEXT NOT NULL REFERENCES requests(id),
      expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS attempts (
      id TEXT PRIMARY KEY,
      request_id TEXT NOT NULL UNIQUE REFERENCES requests(id),
      started_at INTEGER NOT NULL
    );
  `);
  connection = db;
  return db;
}

type RequestRow = { id: string; expires_at: number; can_pay: number };
type Attempt = { id: string; started_at: number };

export class DemoError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

function findRequest(accessToken: string): RequestRow {
  const digest = hash(accessToken);
  const row = database().prepare(`
    SELECT id, expires_at, (pay_token = ?) AS can_pay
    FROM requests WHERE pay_token = ? OR status_token = ?
  `).get(digest, digest, digest) as RequestRow | undefined;
  if (!row) throw new DemoError("This request link could not be found.", 404);
  return row;
}

export function createRequest(qr: unknown) {
  if (qr !== sampleQr) {
    throw new DemoError("This demo only accepts the HomeTap sample PIX QR.", 422);
  }
  const payToken = token();
  const statusToken = token();
  database().prepare("INSERT INTO requests VALUES (?, ?, ?, ?)")
    .run(randomUUID(), hash(payToken), hash(statusToken), Date.now() + 10 * minute);
  return { payToken, statusToken };
}

function view(request: RequestRow, now = Date.now()) {
  const attempt = database().prepare("SELECT id, started_at FROM attempts WHERE request_id = ?")
    .get(request.id) as Attempt | undefined;
  const age = attempt ? now - attempt.started_at : 0;
  let status: "open" | "expired" | "submitted" | "confirmed" | "paid";
  if (!attempt) status = now >= request.expires_at ? "expired" : "open";
  else if (age < 6_000) status = "submitted";
  else if (age < 12_000) status = "confirmed";
  else status = "paid";

  return {
    ...terms,
    status,
    canPay: Boolean(request.can_pay),
    expiresAt: request.expires_at,
    receipt: status === "paid" && attempt ? {
      reference: attempt.id.slice(0, 8).toUpperCase(),
      completedAt: attempt.started_at + 12_000,
    } : null,
  };
}

export type RequestView = ReturnType<typeof view>;

export function readRequest(accessToken: string) {
  return view(findRequest(accessToken));
}

function payerRequest(accessToken: string) {
  const request = findRequest(accessToken);
  if (!request.can_pay) throw new DemoError("Open the payer link to approve a payment.", 403);
  return request;
}

export function createQuote(accessToken: string) {
  const request = payerRequest(accessToken);
  const current = view(request);
  if (current.status !== "open") throw new DemoError("This request is no longer open.", 409);
  const id = randomUUID();
  const expiresAt = Math.min(Date.now() + minute, request.expires_at);
  database().prepare("INSERT INTO quotes VALUES (?, ?, ?)").run(id, request.id, expiresAt);
  return { id, expiresAt };
}

export function approve(accessToken: string, quoteId: unknown) {
  const request = payerRequest(accessToken);
  const db = database();
  db.exec("BEGIN IMMEDIATE");
  try {
    const now = Date.now();
    const current = view(request, now);
    if (current.status === "expired") throw new DemoError("This request has expired.", 409);
    if (current.status === "open") {
      if (typeof quoteId !== "string" || !db.prepare(`
        SELECT 1 FROM quotes WHERE id = ? AND request_id = ? AND expires_at > ?
      `).get(quoteId, request.id, now)) {
        throw new DemoError("Get a fresh quote to continue.", 409);
      }
      db.prepare("INSERT INTO attempts VALUES (?, ?, ?)").run(randomUUID(), request.id, now);
    }
    const result = view(request, now);
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
