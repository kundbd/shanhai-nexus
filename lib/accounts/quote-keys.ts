import { createHash, randomBytes } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { one } from "@/lib/directory/db";

export const requestsPerMinute = 30;
const hash = (key: string) => createHash("sha256").update(key).digest("hex");

export function quoteKeySuffix(db: DatabaseSync, member: number) {
  return one<{suffix: string | null}>(db, "SELECT suffix FROM quote_api_keys WHERE account_id=?", member)?.suffix ?? null;
}

export function issueQuoteKey(db: DatabaseSync, member: number) {
  const key = "snq_" + randomBytes(32).toString("base64url");
  const result = db.prepare(`INSERT INTO quote_api_keys (account_id,digest,suffix) VALUES (?,?,?)
    ON CONFLICT(account_id) DO UPDATE SET digest=excluded.digest,suffix=excluded.suffix
    WHERE quote_api_keys.digest IS NULL`).run(member, hash(key), key.slice(-6));
  return result.changes ? key : null;
}

export function revokeQuoteKey(db: DatabaseSync, member: number, suffix: string) {
  return db.prepare("UPDATE quote_api_keys SET digest=NULL,suffix=NULL WHERE account_id=? AND suffix=?").run(member,suffix).changes > 0;
}

export function consumeQuoteKey(db: DatabaseSync, authorization: string | null, now = Date.now()) {
  const match = /^Bearer (snq_[A-Za-z0-9_-]{43})$/i.exec(authorization ?? "");
  if (!match) return { status: 401 } as const;
  const digest = hash(match[1]);
  const start = Math.floor(now / 60_000) * 60_000;
  const key = one<{window_start:number; requests:number}>(db,"SELECT window_start,requests FROM quote_api_keys WHERE digest=?",digest);
  if (!key) return { status: 401 } as const;
  const retry = Math.max(1,Math.ceil((start + 60_000 - now)/1000));
  if (key.window_start === start && key.requests >= requestsPerMinute) return { status:429, retry } as const;
  const row = one<{requests:number}>(db,`UPDATE quote_api_keys SET
    requests=CASE WHEN window_start=? THEN requests+1 ELSE 1 END, window_start=?
    WHERE digest=? AND (window_start<>? OR requests<?) RETURNING requests`,start,start,digest,start,requestsPerMinute);
  if (row) return { status:200, remaining:requestsPerMinute-row.requests } as const;
  return one(db,"SELECT 1 FROM quote_api_keys WHERE digest=?",digest) ? { status:429, retry } as const : { status:401 } as const;
}
