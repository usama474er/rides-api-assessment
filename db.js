"use strict";

const { Pool } = require("pg");

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: Number(process.env.PG_POOL_MAX) || 10,
  connectionTimeoutMillis: 5000,
  idleTimeoutMillis: 30000,
  // Server-side safety nets. Check that no legitimate query needs longer.
  statement_timeout: 15000,
  idle_in_transaction_session_timeout: 10000,
  application_name: "rides-api",
});

// Without listeners, a connection terminated by the server can crash Node,
// whether the client is idle in the pool or checked out.
pool.on("error", (err) => console.error("idle pg client error", err.message));
pool.on("connect", (client) => {
  client.on("error", (err) => console.error("pg client error", err.message));
});

module.exports = pool;
