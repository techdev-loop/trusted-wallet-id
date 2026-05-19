import { Router } from "express";
import { StatusCodes } from "http-status-codes";
import { z } from "zod";
import { HttpError } from "../lib/http-error.js";
import { walletDb } from "../db/pool.js";

const router = Router();
const chainSchema = z.enum(["tron", "ethereum", "bsc"]);

router.get("/:chain/config", async (req, res) => {
  const parsed = chainSchema.safeParse(req.params.chain);
  if (!parsed.success) {
    throw new HttpError("Invalid chain", StatusCodes.BAD_REQUEST);
  }

  const result = await walletDb.query<{ default_recipient_address: string; updated_at: Date }>(
    `
      SELECT default_recipient_address, updated_at
      FROM chain_pay_settings
      WHERE chain = $1
      LIMIT 1
    `,
    [parsed.data]
  );

  const row = result.rows[0];
  if (!row) {
    throw new HttpError("Chain pay config not found", StatusCodes.NOT_FOUND);
  }

  res.status(StatusCodes.OK).json({
    chain: parsed.data,
    defaultRecipientAddress: row.default_recipient_address,
    updatedAt: row.updated_at.toISOString()
  });
});

export { router as chainPayRoutes };
