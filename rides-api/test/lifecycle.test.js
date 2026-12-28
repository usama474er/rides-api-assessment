"use strict";

const test = require("node:test");
const assert = require("node:assert");
const http = require("node:http");
const { EventEmitter } = require("node:events");
const { installGracefulShutdown } = require("../lifecycle");

const quiet = { log() {}, error() {} };

async function start(handler, options) {
  const server = http.createServer(handler);
  const signals = new EventEmitter();
  let done;
  const exited = new Promise((resolve) => (done = resolve));
  installGracefulShutdown(server, { signals, exit: done, logger: quiet, ...options });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { server, signals, exited, url: `http://127.0.0.1:${server.address().port}` };
}

test("finishes the in-flight request, then closes dependencies", async () => {
  const order = [];
  let arrived;
  const inFlight = new Promise((resolve) => (arrived = resolve));
  const app = await start(
    (req, res) => {
      arrived();
      setTimeout(() => {
        order.push("response");
        res.end("ok");
      }, 200);
    },
    { closers: [async () => order.push("pool")], timeoutMs: 5000 }
  );

  const request = fetch(app.url).then((r) => r.text());
  await inFlight;
  app.signals.emit("SIGTERM");

  assert.strictEqual(await request, "ok");
  assert.strictEqual(await app.exited, 0);
  assert.deepStrictEqual(order, ["response", "pool"]);
});

test("exits with an error if a dependency never closes", async () => {
  const app = await start((req, res) => res.end(), {
    closers: [() => new Promise(() => {})],
    timeoutMs: 100,
  });
  app.signals.emit("SIGTERM");
  assert.strictEqual(await app.exited, 1);
});
