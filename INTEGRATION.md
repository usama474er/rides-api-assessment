# Required changes to the existing application

The assessment does not include the application source, so these files are new
and nothing existing was edited. Do these steps before building the image.

## 1. server.js: replace the last line

Current:

```js
app.listen(3000, () => console.log("listening"));
```

New (put the require lines with the other imports):

```js
const pool = require("./db");
const { installGracefulShutdown } = require("./lifecycle");

const server = app.listen(3000, () => console.log("listening"));
installGracefulShutdown(server, { closers: [() => pool.end()] });
```

If Redis or other clients are created by the app, add their close calls to `closers`.
If a reverse proxy keeps connections open, set `server.keepAliveTimeout` higher than
the proxy's idle timeout. The proxy is not described, so it is not set here.

## 2. Use one pool

Replace the existing `new Pool(...)` with `require("./db")` everywhere. Two pools
would break the connection budget. `/ready` should use this pool too.

## 3. Receipts route

Delete the old `/receipts/:id/pdf` handler and register the new one:

```js
const { registerReceiptPdfRoute } = require("./routes/receipts");
registerReceiptPdfRoute(router, { pool, requireAuth, renderPdf });
```

Keep the existing `requireAuth` and `renderPdf`.

## 4. Check these assumptions

| Assumption | If wrong |
|---|---|
| CommonJS (`require`) | Convert the new files to ES modules |
| `server.js` is the entry point | Change `CMD` in the Dockerfile to match `npm start` |
| `package-lock.json` is committed | Generate and commit it; `npm ci` needs it |
| `npm run build` needs no real database | Give it a dummy value in that step |
| The app writes no files under `/app` | Give it a writable volume |
| `pg` is already a dependency | Add it |
| Private packages come from `registry.npmjs.org` | Change the line in the workflow |
| `.npmrc` in the repo has no settings the build needs | Add them to the temporary npmrc |
