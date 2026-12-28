"use strict";

// Dependencies are passed in because their real module paths are not known.
function registerReceiptPdfRoute(router, { pool, requireAuth, renderPdf }) {
  router.get("/receipts/:id/pdf", requireAuth, async (req, res, next) => {
    try {
      // One SELECT needs no explicit transaction. pool.query returns the
      // connection on success and on error, before the slow PDF rendering.
      const { rows } = await pool.query(
        "SELECT * FROM receipts WHERE id = $1 AND user_id = $2",
        [req.params.id, req.user.id]
      );
      if (!rows.length) return res.status(404).end();

      const pdf = await renderPdf(rows[0]);
      res.type("application/pdf").send(pdf);
    } catch (err) {
      next(err);
    }
  });
}

module.exports = { registerReceiptPdfRoute };
