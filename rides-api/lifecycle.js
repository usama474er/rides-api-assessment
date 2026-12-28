"use strict";

// Drains the HTTP server on SIGTERM/SIGINT, then closes dependencies.
function installGracefulShutdown(server, options = {}) {
  const {
    closers = [],
    timeoutMs = Number(process.env.SHUTDOWN_TIMEOUT_MS) || 30000,
    signals = process,
    exit = process.exit,
    logger = console,
  } = options;
  let shuttingDown = false;

  // Ask keep-alive clients to reconnect elsewhere while we drain.
  server.prependListener("request", (req, res) => {
    if (shuttingDown) res.setHeader("Connection", "close");
  });

  async function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.log(`${signal} received, draining`);

    const sweep = setInterval(() => server.closeIdleConnections(), 100);
    const deadline = setTimeout(() => {
      clearInterval(sweep);
      logger.error("shutdown timed out");
      exit(1);
    }, timeoutMs);

    let code = 0;
    try {
      // Stops new connections and waits for in-flight requests.
      await new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
      for (const close of closers) await close();
    } catch (err) {
      logger.error("shutdown failed", err);
      code = 1;
    }
    clearInterval(sweep);
    clearTimeout(deadline);
    exit(code);
  }

  signals.on("SIGTERM", () => shutdown("SIGTERM"));
  signals.on("SIGINT", () => shutdown("SIGINT"));
}

module.exports = { installGracefulShutdown };
