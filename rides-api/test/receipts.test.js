"use strict";

const test = require("node:test");
const assert = require("node:assert");
const { registerReceiptPdfRoute } = require("../routes/receipts");

async function call({ rows = [], queryError, renderError }) {
  let handler;
  const router = { get: (path, auth, fn) => (handler = fn) };
  const pool = {
    query: async () => {
      if (queryError) throw queryError;
      return { rows };
    },
  };
  const renderPdf = async () => {
    if (renderError) throw renderError;
    return "pdf";
  };
  registerReceiptPdfRoute(router, { pool, requireAuth: null, renderPdf });

  const out = {};
  const res = {
    status: (code) => ((out.status = code), res),
    end: () => res,
    type: (type) => ((out.type = type), res),
    send: (body) => (out.body = body),
  };
  await handler({ params: { id: "1" }, user: { id: 2 } }, res, (err) => (out.error = err));
  return out;
}

test("missing receipt returns 404", async () => {
  assert.strictEqual((await call({})).status, 404);
});

test("success sends the PDF", async () => {
  const out = await call({ rows: [{}] });
  assert.deepStrictEqual(out, { type: "application/pdf", body: "pdf" });
});

test("query and render errors reach the error handler", async () => {
  const boom = new Error("boom");
  assert.strictEqual((await call({ queryError: boom })).error, boom);
  assert.strictEqual((await call({ rows: [{}], renderError: boom })).error, boom);
});
