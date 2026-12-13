import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmdirSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import worker from "./index.js";

const schema = readFileSync(new URL("../migrations/0001_init.sql", import.meta.url), "utf8");
const transaction = {
  date: "2026-12-13",
  merchant: "Persistence test",
  amount_cents: 12345,
  type: "expense",
  category: "Groceries",
  account: "Test account",
  tags: ["Test tag"],
};

function d1(database) {
  return {
    prepare(sql) {
      function statement(values = []) {
        return {
          bind(...bound) { return statement(bound); },
          async first() { return database.prepare(sql).get(...values) ?? null; },
          async all() { return { results: database.prepare(sql).all(...values) }; },
          async run() {
            return { meta: { changes: Number(database.prepare(sql).run(...values).changes) } };
          },
        };
      }
      return statement();
    },
  };
}

async function fixture(t, filename = ":memory:") {
  let database = new DatabaseSync(filename);
  database.exec(schema);
  t.after(() => database.close());
  const env = {
    DB: d1(database),
    OWNER_PASSWORD: "test-owner-password",
    SESSION_SECRET: "test-session-secret-not-for-production",
  };
  const login = await worker.fetch(new Request("http://localhost/api/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ password: env.OWNER_PASSWORD }),
  }), env);
  assert.equal(login.status, 200);
  const cookie = login.headers.get("set-cookie").split(";")[0];
  return {
    database,
    async call(path, method = "GET", body) {
      return worker.fetch(new Request(`http://localhost${path}`, {
        method,
        headers: { cookie, "content-type": "application/json" },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }), env);
    },
    reopen() {
      database.close();
      database = new DatabaseSync(filename);
      env.DB = d1(database);
    },
  };
}

test("transactions and preferences survive closing and reopening the database", async t => {
  const directory = mkdtempSync(join(tmpdir(), "ledgerly-storage-"));
  const filename = join(directory, "storage.sqlite");
  const app = await fixture(t, filename);
  t.after(() => { unlinkSync(filename); rmdirSync(directory); });
  const saved = await app.call("/api/transactions", "POST", transaction);
  assert.equal(saved.status, 200);
  assert.deepEqual(await saved.json(), { inserted: 1, duplicates: 0, skipped: 0 });
  const preferences = {
    categories: ["Custom category"],
    accounts: ["Test account"],
    tags: ["Test tag"],
    assetsTotal: 1000,
    liabilitiesTotal: 100,
    netWorthConfigured: true,
    selectedPeriod: "this-month",
  };
  assert.equal((await app.call("/api/preferences", "PUT", preferences)).status, 200);
  app.reopen();
  const state = await (await app.call("/api/state")).json();
  assert.equal(state.transactions.length, 1);
  assert.equal(state.transactions[0].date, transaction.date);
  assert.equal(state.transactions[0].amount_cents, 12345);
  assert.equal(state.transactions[0].amount, 123.45);
  assert.deepEqual(state.transactions[0].tags, ["Test tag"]);
  assert.deepEqual(state.tags, ["Test tag"]);
  for (const [key, value] of Object.entries(preferences)) {
    assert.deepEqual(state.settings[key], value);
  }
});

test("invalid and duplicate saves return errors without adding records", async t => {
  const app = await fixture(t);
  const invalid = await app.call("/api/transactions", "POST", { ...transaction, date: "invalid" });
  assert.equal(invalid.status, 400);
  assert.match((await invalid.json()).error, /not saved/);
  assert.equal((await app.call("/api/transactions", "POST", transaction)).status, 200);
  const duplicate = await app.call("/api/transactions", "POST", transaction);
  assert.equal(duplicate.status, 409);
  assert.match((await duplicate.json()).error, /already saved/);
  assert.equal((await (await app.call("/api/state")).json()).transactions.length, 1);
});

test("batch saves retain inserted, duplicate and skipped counts", async t => {
  const app = await fixture(t);
  const response = await app.call("/api/transactions", "POST", [
    transaction, transaction, { ...transaction, amount_cents: 0 },
  ]);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { inserted: 1, duplicates: 1, skipped: 1 });
});

test("saved tags override legacy tags, including an explicitly empty list", async t => {
  const app = await fixture(t);
  app.database.prepare("INSERT INTO tags(name,created_at) VALUES(?,?)").run("Legacy", "2026-12-13");
  assert.deepEqual((await (await app.call("/api/state")).json()).tags, ["Legacy"]);
  for (const tags of [["Saved tag"], []]) {
    assert.equal((await app.call("/api/preferences", "PUT", { tags })).status, 200);
    assert.deepEqual((await (await app.call("/api/state")).json()).tags, tags);
  }
});
