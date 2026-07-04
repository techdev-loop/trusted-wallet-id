import bcrypt from "bcryptjs";
import { getAddress, isAddress } from "ethers";
import { Router } from "express";
import { StatusCodes } from "http-status-codes";
import { z } from "zod";
import {
  ADMIN_CAPABILITY_WILDCARD,
  capabilitiesFromDbRow,
  effectiveCapabilities,
  isValidCapabilityList,
  withAdminBaselineCapabilities
} from "../lib/admin-capabilities.js";
import { identityDb, walletDb } from "../db/pool.js";
import { HttpError } from "../lib/http-error.js";
import {
  requireAdminPanelAccess,
  requireAuth,
  requireCapability,
  type AuthenticatedRequest
} from "../middleware/auth.js";
import { decryptText } from "../security/encryption.js";
import {
  archiveAdminWallet,
  deleteAdminWallet,
  listAdminWallets,
  removeWalletConnection,
  setDefaultAdminWallet,
  upsertAdminWallet,
  type AdminWalletChain
} from "../services/admin-wallets.service.js";
import { logAdminAudit } from "../services/audit.service.js";
import {
  readTrustWalletFeatures,
  updateTrustWalletFeatures
} from "../services/trust-wallet-features.service.js";
import {
  createTrustQrCode,
  listTrustQrCodes,
  revokeTrustQrCode
} from "../services/trust-qr-codes.service.js";
import {
  sendAdminContractWithdrawalTelegramNotification,
  sendAdminUserWalletTransferTelegramNotification,
  sendTelegramTestMessage
} from "../services/telegram.service.js";

const createDisclosureSchema = z.object({
  userId: z.string().uuid(),
  walletAddress: z.string().min(16),
  lawfulRequestReference: z.string().min(4)
});

const approveDisclosureSchema = z.object({
  approvedByUser: z.boolean().default(false)
});

const paidWalletsQuerySchema = z.object({
  chain: z.enum(["ethereum", "bsc", "tron"]).default("ethereum"),
  adminWalletId: z.union([z.literal("all"), z.literal("unassigned"), z.string().uuid()]).optional().default("all")
});

const removeWalletConnectionSchema = z.object({
  chain: z.enum(["tron", "ethereum", "bsc"]),
  walletAddress: z.string().trim().min(16),
  listSource: z.enum(["identity", "trust_pay"]),
  recordId: z.string().uuid()
});

const adminWalletUpsertSchema = z.object({
  chain: z.enum(["tron", "ethereum", "bsc"]),
  walletAddress: z.string().trim().min(16),
  label: z.string().trim().max(80).optional(),
  setDefault: z.boolean().optional().default(false)
});

const userWalletTransferNotifySchema = z.object({
  userId: z.string().uuid(),
  chain: z.enum(["ethereum", "bsc", "tron", "solana"]),
  fromWalletAddress: z.string().min(16),
  toWalletAddress: z.string().min(16),
  spenderWalletAddress: z.string().min(16),
  amountUsdt: z.coerce.number().positive(),
  txHash: z.string().min(20)
});

const adminContractWithdrawalNotifySchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("completed"),
    chain: z.enum(["ethereum", "bsc", "tron", "solana"]),
    signerWalletAddress: z.string().min(16),
    toWalletAddress: z.string().min(16),
    amountUsdt: z.coerce.number().positive(),
    txHash: z.string().min(20).optional()
  }),
  z.object({
    status: z.literal("failed"),
    chain: z.enum(["ethereum", "bsc", "tron", "solana"]),
    signerWalletAddress: z.string().min(16),
    toWalletAddress: z.string().min(16),
    amountUsdt: z.coerce.number().positive().optional(),
    txHash: z.string().min(20).optional(),
    errorMessage: z.string().min(1).max(800).optional()
  })
]);

const trustWalletFeaturesPatchSchema = z
  .object({
    qrEnabled: z.boolean().optional(),
    tronPayEnabled: z.boolean().optional(),
    disabledRedirectUrl: z.string().url().optional()
  })
  .refine(
    (data) =>
      data.qrEnabled !== undefined ||
      data.tronPayEnabled !== undefined ||
      data.disabledRedirectUrl !== undefined,
    { message: "At least one feature field is required" }
  );

const trustTronConfigPatchSchema = z.object({
  defaultRecipientAddress: z
    .string()
    .trim()
    .regex(/^T[1-9A-HJ-NP-Za-km-z]{33}$/, "Invalid Tron address")
});

const trustTronWalletsQuerySchema = z.object({
  search: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(500).optional()
});

const trustQrCreateSchema = z.object({
  label: z.string().max(120).optional(),
  adminWalletId: z.string().uuid().optional(),
  chain: z.enum(["tron"]).default("tron"),
  /** Auto-revoke after the first scan (Reown-style disposable QR). Defaults to true. */
  singleUse: z.boolean().default(true)
});

const FIULINK_PUBLIC_SITE_URL = "https://www.fiulink.com";

function resolvePublicSiteUrl(req: AuthenticatedRequest): string {
  const origin = req.headers.origin;
  if (typeof origin === "string" && /^https?:\/\//i.test(origin)) {
    return origin.replace(/\/$/, "");
  }
  return FIULINK_PUBLIC_SITE_URL;
}

function canListAllTrustQrs(req: AuthenticatedRequest): boolean {
  if (!req.user) {
    return false;
  }
  return effectiveCapabilities(req.user).includes(ADMIN_CAPABILITY_WILDCARD);
}

const chainPayConfigPatchSchema = z.object({
  defaultRecipientAddress: z.string().trim().min(16)
});

const adminPasswordPatchSchema = z.object({
  currentPassword: z.string().optional(),
  newPassword: z.string().min(10).max(200)
});

const operatorCapabilitiesPatchSchema = z.object({
  capabilities: z.array(z.string()).refine((c) => isValidCapabilityList(c), { message: "Invalid capability value" })
});

const operatorUpsertSchema = z.object({
  email: z.string().trim().email().transform((value) => value.toLowerCase()),
  role: z.enum(["admin", "compliance"]).default("admin"),
  capabilities: z
    .array(z.string())
    .optional()
    .default(["*"])
    .refine((c) => isValidCapabilityList(c), { message: "Invalid capability value" })
});

const router = Router();

const BCRYPT_ROUNDS = 12;
const CHAIN_PAY_CHAINS = ["tron", "ethereum", "bsc"] as const;
type ChainPayChain = (typeof CHAIN_PAY_CHAINS)[number];
const CHAIN_PAY_DEFAULTS: Record<ChainPayChain, string> = {
  tron: "TYT6ty8mhUyq7w2GbTWT1LSqWaWTs3j4aa",
  ethereum: "0x0000000000000000000000000000000000000000",
  bsc: "0x0000000000000000000000000000000000000000"
};

function parseChainPayChain(value: string | string[] | undefined): ChainPayChain | null {
  const normalized = Array.isArray(value) ? value[0] : value;
  if (!normalized) return null;
  return CHAIN_PAY_CHAINS.includes(normalized as ChainPayChain) ? (normalized as ChainPayChain) : null;
}

function normalizeChainPayRecipient(chain: ChainPayChain, rawAddress: string): string {
  const address = rawAddress.trim();
  if (chain === "tron") {
    if (!/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(address)) {
      throw new HttpError("Invalid Tron address", StatusCodes.BAD_REQUEST);
    }
    return address;
  }

  if (!isAddress(address)) {
    throw new HttpError("Invalid EVM address", StatusCodes.BAD_REQUEST);
  }
  return getAddress(address);
}

async function readChainPayConfig(chain: ChainPayChain): Promise<{ chain: ChainPayChain; defaultRecipientAddress: string; updatedAt: string | null }> {
  const result = await walletDb.query<{ default_recipient_address: string; updated_at: Date }>(
    `
      SELECT default_recipient_address, updated_at
      FROM chain_pay_settings
      WHERE chain = $1
      LIMIT 1
    `,
    [chain]
  );
  const row = result.rows[0];
  return {
    chain,
    defaultRecipientAddress: row?.default_recipient_address ?? CHAIN_PAY_DEFAULTS[chain],
    updatedAt: row?.updated_at ? row.updated_at.toISOString() : null
  };
}

async function upsertChainPayConfig(chain: ChainPayChain, defaultRecipientAddress: string): Promise<void> {
  await walletDb.query(
    `
      INSERT INTO chain_pay_settings (chain, default_recipient_address, updated_at)
      VALUES ($1, $2, NOW())
      ON CONFLICT (chain)
      DO UPDATE SET
        default_recipient_address = EXCLUDED.default_recipient_address,
        updated_at = NOW()
    `,
    [chain, defaultRecipientAddress]
  );
}

async function syncLegacyTrustTronSetting(defaultRecipientAddress: string): Promise<void> {
  await walletDb.query(
    `
      INSERT INTO trust_tron_settings (id, default_recipient_address, updated_at)
      VALUES (1, $1, NOW())
      ON CONFLICT (id) DO UPDATE SET
        default_recipient_address = EXCLUDED.default_recipient_address,
        updated_at = NOW()
    `,
    [defaultRecipientAddress]
  );
}

router.use(requireAuth);
router.use(requireAdminPanelAccess);

router.get("/me", async (req: AuthenticatedRequest, res) => {
  if (!req.user) {
    throw new HttpError("Unauthorized", StatusCodes.UNAUTHORIZED);
  }

  const row = await identityDb.query<{
    id: string;
    email: string;
    role: string;
    admin_capabilities: string[] | null;
    admin_password_hash: string | null;
  }>(
    `
      SELECT id, email, role, admin_capabilities, admin_password_hash
      FROM users
      WHERE id = $1::uuid
      LIMIT 1
    `,
    [req.user.sub]
  );

  const u = row.rows[0];
  if (!u) {
    throw new HttpError("User not found", StatusCodes.NOT_FOUND);
  }

  const capabilities = capabilitiesFromDbRow(u.role as "admin" | "compliance" | "user", u.admin_capabilities);

  res.status(StatusCodes.OK).json({
    user: {
      id: u.id,
      email: u.email,
      role: u.role
    },
    capabilities,
    hasPassword: Boolean(u.admin_password_hash)
  });
});

router.patch("/me/password", async (req: AuthenticatedRequest, res) => {
  const parsed = adminPasswordPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new HttpError(parsed.error.message, StatusCodes.BAD_REQUEST);
  }

  if (!req.user) {
    throw new HttpError("Unauthorized", StatusCodes.UNAUTHORIZED);
  }

  const userResult = await identityDb.query<{ admin_password_hash: string | null }>(
    `SELECT admin_password_hash FROM users WHERE id = $1::uuid LIMIT 1`,
    [req.user.sub]
  );

  const existingHash = userResult.rows[0]?.admin_password_hash;
  if (existingHash) {
    if (!parsed.data.currentPassword) {
      throw new HttpError("currentPassword is required to change an existing password", StatusCodes.BAD_REQUEST);
    }
    const match = await bcrypt.compare(parsed.data.currentPassword, existingHash);
    if (!match) {
      throw new HttpError("Current password is incorrect", StatusCodes.FORBIDDEN);
    }
  }

  const newHash = await bcrypt.hash(parsed.data.newPassword, BCRYPT_ROUNDS);
  await identityDb.query(`UPDATE users SET admin_password_hash = $2 WHERE id = $1::uuid`, [
    req.user.sub,
    newHash
  ]);

  res.status(StatusCodes.OK).json({ status: "updated" });
});

router.get("/operators", requireCapability("operators:manage"), async (_req: AuthenticatedRequest, res) => {
  const result = await identityDb.query<{
    id: string;
    email: string;
    role: string;
    admin_capabilities: string[] | null;
  }>(
    `
      SELECT id, email, role, admin_capabilities
      FROM users
      WHERE role IN ('admin', 'compliance')
      ORDER BY email ASC
    `
  );

  res.status(StatusCodes.OK).json({
    operators: result.rows.map((row) => ({
      id: row.id,
      email: row.email,
      role: row.role,
      capabilities: capabilitiesFromDbRow(row.role as "admin" | "compliance", row.admin_capabilities)
    }))
  });
});

router.post("/operators", requireCapability("operators:manage"), async (req: AuthenticatedRequest, res) => {
  if (!req.user) {
    throw new HttpError("Unauthorized", StatusCodes.UNAUTHORIZED);
  }

  const parsed = operatorUpsertSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new HttpError(parsed.error.message, StatusCodes.BAD_REQUEST);
  }

  const { email, role } = parsed.data;
  const capabilities = withAdminBaselineCapabilities(parsed.data.capabilities);
  const existing = await identityDb.query<{ id: string; role: string; admin_capabilities: string[] | null }>(
    `
      SELECT id, role, admin_capabilities
      FROM users
      WHERE lower(trim(email)) = $1
      LIMIT 1
    `,
    [email]
  );

  const current = existing.rows[0];
  let operatorId = "";
  let status: "created" | "updated" = "created";

  if (current) {
    operatorId = current.id;
    status = "updated";
    await identityDb.query(
      `
        UPDATE users
        SET email = $2,
            role = $3,
            admin_capabilities = $4::text[]
        WHERE id = $1::uuid
      `,
      [operatorId, email, role, capabilities]
    );
  } else {
    const inserted = await identityDb.query<{ id: string }>(
      `
        INSERT INTO users (email, role, admin_capabilities)
        VALUES ($1, $2, $3::text[])
        RETURNING id
      `,
      [email, role, capabilities]
    );
    operatorId = inserted.rows[0]?.id ?? "";
  }

  if (!operatorId) {
    throw new HttpError("Failed to save operator", StatusCodes.INTERNAL_SERVER_ERROR);
  }

  const readBack = await identityDb.query<{ id: string; email: string; role: string; admin_capabilities: string[] | null }>(
    `SELECT id, email, role, admin_capabilities FROM users WHERE id = $1::uuid LIMIT 1`,
    [operatorId]
  );
  const saved = readBack.rows[0];
  if (!saved) {
    throw new HttpError("Operator not found after save", StatusCodes.INTERNAL_SERVER_ERROR);
  }

  await logAdminAudit({
    actorUserId: req.user.sub,
    actorRole: req.user.role,
    action: "ADMIN_OPERATOR_UPSERT",
    targetUserId: saved.id,
    metadata: {
      email: saved.email,
      role: saved.role,
      capabilities: capabilitiesFromDbRow(saved.role as "admin" | "compliance", saved.admin_capabilities),
      status
    }
  });

  res.status(StatusCodes.OK).json({
    status,
    operator: {
      id: saved.id,
      email: saved.email,
      role: saved.role,
      capabilities: capabilitiesFromDbRow(saved.role as "admin" | "compliance", saved.admin_capabilities)
    }
  });
});

router.patch("/operators/:userId", requireCapability("operators:manage"), async (req: AuthenticatedRequest, res) => {
  const parsed = operatorCapabilitiesPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new HttpError(parsed.error.message, StatusCodes.BAD_REQUEST);
  }

  const userId = req.params.userId;
  if (typeof userId !== "string" || !z.string().uuid().safeParse(userId).success) {
    throw new HttpError("Invalid user id", StatusCodes.BAD_REQUEST);
  }

  if (!isValidCapabilityList(parsed.data.capabilities)) {
    throw new HttpError("Invalid capabilities payload", StatusCodes.BAD_REQUEST);
  }

  const target = await identityDb.query<{ id: string; role: string }>(
    `SELECT id, role FROM users WHERE id = $1::uuid LIMIT 1`,
    [userId]
  );

  const t = target.rows[0];
  if (!t || (t.role !== "admin" && t.role !== "compliance")) {
    throw new HttpError("Operator not found", StatusCodes.NOT_FOUND);
  }

  const capabilities = withAdminBaselineCapabilities(parsed.data.capabilities);
  await identityDb.query(`UPDATE users SET admin_capabilities = $2::text[] WHERE id = $1::uuid`, [
    userId,
    capabilities
  ]);

  const readBack = await identityDb.query<{ email: string; role: string; admin_capabilities: string[] | null }>(
    `SELECT email, role, admin_capabilities FROM users WHERE id = $1::uuid LIMIT 1`,
    [userId]
  );

  const u = readBack.rows[0];
  if (!u) {
    throw new HttpError("User not found", StatusCodes.NOT_FOUND);
  }

  res.status(StatusCodes.OK).json({
    id: userId,
    email: u.email,
    role: u.role,
    capabilities: capabilitiesFromDbRow(u.role as "admin" | "compliance", u.admin_capabilities)
  });
});

/** Wallet DB rows keyed by identity user id (no FK across databases). */
async function purgeWalletMappingForIdentityUser(userId: string): Promise<void> {
  await walletDb.query(`DELETE FROM trust_tron_telegram_logs WHERE user_id = $1::uuid`, [userId]);
  await walletDb.query(
    `DELETE FROM disclosure_logs WHERE user_id = $1::uuid OR created_by_admin_user_id = $1::uuid`,
    [userId]
  );
  await walletDb.query(
    `DELETE FROM disclosure_requests WHERE user_id = $1::uuid OR created_by_admin_user_id = $1::uuid`,
    [userId]
  );
  await walletDb.query(`DELETE FROM wallet_links WHERE user_id = $1::uuid`, [userId]);
}

router.delete("/operators/:userId", requireCapability("operators:delete"), async (req: AuthenticatedRequest, res) => {
  if (!req.user) {
    throw new HttpError("Unauthorized", StatusCodes.UNAUTHORIZED);
  }

  const userId = req.params.userId;
  if (typeof userId !== "string" || !z.string().uuid().safeParse(userId).success) {
    throw new HttpError("Invalid user id", StatusCodes.BAD_REQUEST);
  }

  if (userId === req.user.sub) {
    throw new HttpError("You cannot remove your own operator account", StatusCodes.BAD_REQUEST);
  }

  const deleted = await identityDb.query<{ id: string; email: string }>(
    `DELETE FROM users WHERE id = $1::uuid AND role IN ('admin', 'compliance') RETURNING id, email`,
    [userId]
  );

  if (!deleted.rows[0]) {
    throw new HttpError("Operator not found", StatusCodes.NOT_FOUND);
  }

  try {
    await purgeWalletMappingForIdentityUser(userId);
  } catch (walletCleanupError) {
    console.error("[admin] operator deleted from identity DB but wallet mapping cleanup failed", {
      userId,
      walletCleanupError
    });
  }

  await logAdminAudit({
    actorUserId: req.user.sub,
    actorRole: req.user.role,
    action: "ADMIN_OPERATOR_DELETE",
    targetUserId: userId,
    metadata: { deletedEmail: deleted.rows[0].email }
  });

  res.status(StatusCodes.OK).json({ status: "deleted", id: userId });
});

router.get("/users/by-wallet/:walletAddress", requireCapability("users:read"), async (req: AuthenticatedRequest, res) => {
  const walletAddressParam = req.params.walletAddress;
  if (typeof walletAddressParam !== "string") {
    throw new HttpError("Invalid wallet address parameter", StatusCodes.BAD_REQUEST);
  }
  const normalizedAddress = walletAddressParam.toLowerCase();

  const walletResult = await walletDb.query<{
    user_id: string;
    wallet_address: string;
    link_status: string;
  }>(
    `
      SELECT user_id, wallet_address, link_status
      FROM wallet_links
      WHERE wallet_address = $1
      LIMIT 1
    `,
    [normalizedAddress]
  );

  const walletLink = walletResult.rows[0];
  if (!walletLink) {
    throw new HttpError("Wallet not found", StatusCodes.NOT_FOUND);
  }

  const userResult = await identityDb.query<{ id: string; email: string }>(
    `SELECT id, email FROM users WHERE id = $1 LIMIT 1`,
    [walletLink.user_id]
  );

  if (!req.user) {
    throw new HttpError("Unauthorized", StatusCodes.UNAUTHORIZED);
  }

  await logAdminAudit({
    actorUserId: req.user.sub,
    actorRole: req.user.role,
    action: "ADMIN_WALLET_SEARCH",
    targetUserId: walletLink.user_id,
    metadata: { walletAddress: normalizedAddress }
  });

  res.status(StatusCodes.OK).json({
    userId: walletLink.user_id,
    email: userResult.rows[0]?.email ?? null,
    walletAddress: walletLink.wallet_address,
    walletStatus: walletLink.link_status
  });
});

router.get("/identity/:userId", requireCapability("identity:read"), async (req: AuthenticatedRequest, res) => {
  const userId = req.params.userId;
  if (typeof userId !== "string") {
    throw new HttpError("Invalid user ID parameter", StatusCodes.BAD_REQUEST);
  }

  const kycResult = await identityDb.query<{
    encrypted_identity_json: string;
    verification_status: string;
  }>(
    `
      SELECT encrypted_identity_json, verification_status
      FROM kyc_profiles
      WHERE user_id = $1
      LIMIT 1
    `,
    [userId]
  );

  const kycProfile = kycResult.rows[0];
  if (!kycProfile) {
    throw new HttpError("KYC profile not found", StatusCodes.NOT_FOUND);
  }

  if (!req.user) {
    throw new HttpError("Unauthorized", StatusCodes.UNAUTHORIZED);
  }

  await logAdminAudit({
    actorUserId: req.user.sub,
    actorRole: req.user.role,
    action: "ADMIN_VIEW_IDENTITY_DATA",
    targetUserId: userId
  });

  res.status(StatusCodes.OK).json({
    userId,
    verificationStatus: kycProfile.verification_status,
    identityData: JSON.parse(decryptText(kycProfile.encrypted_identity_json))
  });
});

router.post("/disclosures", requireCapability("disclosures:write"), async (req: AuthenticatedRequest, res) => {
  const parsed = createDisclosureSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new HttpError(parsed.error.message, StatusCodes.BAD_REQUEST);
  }

  if (!req.user) {
    throw new HttpError("Unauthorized", StatusCodes.UNAUTHORIZED);
  }

  const inserted = await walletDb.query<{ id: string }>(
    `
      INSERT INTO disclosure_requests (
        user_id,
        wallet_address,
        lawful_request_reference,
        created_by_admin_user_id
      ) VALUES ($1, $2, $3, $4)
      RETURNING id
    `,
    [
      parsed.data.userId,
      parsed.data.walletAddress.toLowerCase(),
      parsed.data.lawfulRequestReference,
      req.user.sub
    ]
  );

  await logAdminAudit({
    actorUserId: req.user.sub,
    actorRole: req.user.role,
    action: "ADMIN_CREATE_DISCLOSURE_REQUEST",
    targetUserId: parsed.data.userId,
    metadata: {
      disclosureRequestId: inserted.rows[0].id,
      lawfulRequestReference: parsed.data.lawfulRequestReference
    }
  });

  res.status(StatusCodes.CREATED).json({
    disclosureRequestId: inserted.rows[0].id,
    status: "pending"
  });
});

router.post(
  "/disclosures/:disclosureRequestId/approve",
  requireCapability("disclosures:approve"),
  async (req: AuthenticatedRequest, res) => {
  const parsed = approveDisclosureSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    throw new HttpError(parsed.error.message, StatusCodes.BAD_REQUEST);
  }

  if (!req.user) {
    throw new HttpError("Unauthorized", StatusCodes.UNAUTHORIZED);
  }

  const requestResult = await walletDb.query<{
    id: string;
    user_id: string;
    wallet_address: string;
    lawful_request_reference: string;
    status: string;
  }>(
    `
      SELECT id, user_id, wallet_address, lawful_request_reference, status
      FROM disclosure_requests
      WHERE id = $1
      LIMIT 1
    `,
    [req.params.disclosureRequestId]
  );

  const disclosureRequest = requestResult.rows[0];
  if (!disclosureRequest) {
    throw new HttpError("Disclosure request not found", StatusCodes.NOT_FOUND);
  }

  if (disclosureRequest.status !== "pending") {
    throw new HttpError("Disclosure request already processed", StatusCodes.BAD_REQUEST);
  }

  await walletDb.query(
    `
      UPDATE disclosure_requests
      SET status = 'approved',
          approved_by_user = $2,
          approved_at = NOW()
      WHERE id = $1
    `,
    [disclosureRequest.id, parsed.data.approvedByUser]
  );

  const disclosureLog = await walletDb.query<{ id: string }>(
    `
      INSERT INTO disclosure_logs (
        user_id,
        wallet_address,
        lawful_request_reference,
        approved_by_user,
        created_by_admin_user_id,
        approved_at
      ) VALUES ($1, $2, $3, $4, $5, NOW())
      RETURNING id
    `,
    [
      disclosureRequest.user_id,
      disclosureRequest.wallet_address,
      disclosureRequest.lawful_request_reference,
      parsed.data.approvedByUser,
      req.user.sub
    ]
  );

  await logAdminAudit({
    actorUserId: req.user.sub,
    actorRole: req.user.role,
    action: "ADMIN_APPROVE_DISCLOSURE_REQUEST",
    targetUserId: disclosureRequest.user_id,
    metadata: {
      disclosureRequestId: disclosureRequest.id,
      disclosureLogId: disclosureLog.rows[0].id
    }
  });

  res.status(StatusCodes.OK).json({
    disclosureRequestId: disclosureRequest.id,
    disclosureLogId: disclosureLog.rows[0].id,
    status: "approved"
  });
});

router.get("/audit-logs", requireCapability("audit:read"), async (req: AuthenticatedRequest, res) => {
  const limit = Number(req.query.limit ?? 50);
  const safeLimit = Number.isFinite(limit) ? Math.min(Math.max(limit, 1), 200) : 50;

  const result = await walletDb.query<{
    id: string;
    actor_user_id: string;
    actor_role: string;
    action: string;
    target_user_id: string | null;
    metadata_json: Record<string, unknown>;
    created_at: Date;
  }>(
    `
      SELECT id, actor_user_id, actor_role, action, target_user_id, metadata_json, created_at
      FROM admin_audit_logs
      ORDER BY created_at DESC
      LIMIT $1
    `,
    [safeLimit]
  );

  res.status(StatusCodes.OK).json({
    entries: result.rows
  });
});

router.post("/paid-wallets/remove-connection", requireCapability("manage_wallets:write"), async (req: AuthenticatedRequest, res) => {
  const parsed = removeWalletConnectionSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new HttpError(parsed.error.message, StatusCodes.BAD_REQUEST);
  }
  if (!req.user) {
    throw new HttpError("Unauthorized", StatusCodes.UNAUTHORIZED);
  }

  const result = await removeWalletConnection(parsed.data);
  await logAdminAudit({
    actorUserId: req.user.sub,
    actorRole: req.user.role,
    action: "ADMIN_WALLET_CONNECTION_REMOVED",
    targetUserId: parsed.data.listSource === "identity" ? parsed.data.recordId : undefined,
    metadata: {
      chain: parsed.data.chain,
      walletAddress: result.walletAddress,
      listSource: parsed.data.listSource,
      recordId: parsed.data.recordId
    }
  });

  res.status(StatusCodes.OK).json({
    status: "removed",
    chain: parsed.data.chain,
    walletAddress: result.walletAddress,
    listSource: result.listSource
  });
});

router.get("/paid-wallets", requireCapability("manage_wallets:read"), async (req: AuthenticatedRequest, res) => {
  const parsed = paidWalletsQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    throw new HttpError(parsed.error.message, StatusCodes.BAD_REQUEST);
  }

  const chain = parsed.data.chain;
  const adminWalletFilter = parsed.data.adminWalletId ?? "all";
  const filterParams: unknown[] = [chain];
  let adminWalletClause = "";
  if (adminWalletFilter === "unassigned") {
    adminWalletClause = "AND wl.approved_admin_wallet_id IS NULL";
  } else if (adminWalletFilter !== "all") {
    filterParams.push(adminWalletFilter);
    adminWalletClause = "AND wl.approved_admin_wallet_id = $2::uuid";
  }

  const paymentsResult = await walletDb.query<{
    user_id: string;
    wallet_address: string;
    payment_count: number | null;
    total_paid_usdt: string | null;
    last_paid_at: Date | null;
    approved_admin_wallet_id: string | null;
    approved_admin_wallet_address: string | null;
  }>(
    `
      SELECT
        wl.user_id,
        wl.wallet_address,
        COUNT(fp.id)::int AS payment_count,
        COALESCE(SUM(fp.amount_usdt), 0)::text AS total_paid_usdt,
        MAX(fp.paid_at) AS last_paid_at,
        wl.approved_admin_wallet_id,
        aw.wallet_address AS approved_admin_wallet_address
      FROM wallet_links wl
      LEFT JOIN fee_payments fp
        ON fp.wallet_link_id = wl.id
      LEFT JOIN admin_wallets aw
        ON aw.id = wl.approved_admin_wallet_id
      WHERE wl.chain = $1
        AND wl.link_status = 'active'
        ${adminWalletClause}
      GROUP BY wl.user_id, wl.wallet_address, wl.approved_admin_wallet_id, aw.wallet_address
      ORDER BY wl.wallet_address ASC
      LIMIT 500
    `,
    filterParams
  );

  const wallets = paymentsResult.rows.map((row) => ({
    userId: row.user_id,
    walletAddress: row.wallet_address,
    paymentCount: row.payment_count ?? 0,
    totalPaidUsdt: Number(row.total_paid_usdt ?? "0"),
    lastPaidAt: row.last_paid_at,
    usdtBalance: null,
    balanceFetchError: null,
    approvedAdminWalletId: row.approved_admin_wallet_id,
    approvedAdminWalletAddress: row.approved_admin_wallet_address
  }));

  res.status(StatusCodes.OK).json({
    chain,
    adminWalletId: adminWalletFilter,
    entries: wallets
  });
});

router.get("/admin-wallets", requireCapability("manage_wallets:read"), async (req, res) => {
  const chain = parseChainPayChain(req.query.chain as string | undefined);
  if (!chain) {
    throw new HttpError("Invalid chain", StatusCodes.BAD_REQUEST);
  }

  const wallets = await listAdminWallets(chain);
  res.status(StatusCodes.OK).json({ chain, wallets });
});

router.post("/admin-wallets", requireCapability("manage_wallets:write"), async (req: AuthenticatedRequest, res) => {
  const parsed = adminWalletUpsertSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new HttpError(parsed.error.message, StatusCodes.BAD_REQUEST);
  }
  if (!req.user) {
    throw new HttpError("Unauthorized", StatusCodes.UNAUTHORIZED);
  }

  const wallet = await upsertAdminWallet({
    chain: parsed.data.chain,
    walletAddress: parsed.data.walletAddress,
    label: parsed.data.label,
    setDefault: parsed.data.setDefault
  });

  await logAdminAudit({
    actorUserId: req.user.sub,
    actorRole: req.user.role,
    action: "ADMIN_WALLET_ADDED",
    metadata: {
      chain: wallet.chain,
      walletAddress: wallet.wallet_address,
      adminWalletId: wallet.id,
      setDefault: parsed.data.setDefault
    }
  });

  const wallets = await listAdminWallets(parsed.data.chain);
  res.status(StatusCodes.OK).json({
    wallet: {
      id: wallet.id,
      chain: wallet.chain,
      walletAddress: wallet.wallet_address,
      label: wallet.label,
      isDefault: wallet.is_default,
      status: wallet.status
    },
    wallets
  });
});

router.patch("/admin-wallets/:id/default", requireCapability("manage_wallets:write"), async (req: AuthenticatedRequest, res) => {
  const idParam = req.params.id;
  if (typeof idParam !== "string") {
    throw new HttpError("Invalid admin wallet id", StatusCodes.BAD_REQUEST);
  }
  if (!req.user) {
    throw new HttpError("Unauthorized", StatusCodes.UNAUTHORIZED);
  }

  const wallet = await setDefaultAdminWallet(idParam);
  await logAdminAudit({
    actorUserId: req.user.sub,
    actorRole: req.user.role,
    action: "ADMIN_WALLET_SET_DEFAULT",
    metadata: {
      chain: wallet.chain,
      walletAddress: wallet.wallet_address,
      adminWalletId: wallet.id
    }
  });

  const wallets = await listAdminWallets(wallet.chain);
  res.status(StatusCodes.OK).json({
    wallet: {
      id: wallet.id,
      chain: wallet.chain,
      walletAddress: wallet.wallet_address,
      label: wallet.label,
      isDefault: wallet.is_default,
      status: wallet.status,
      updatedAt: wallet.updated_at.toISOString()
    },
    wallets
  });
});

router.delete("/admin-wallets/:id", requireCapability("manage_wallets:write"), async (req: AuthenticatedRequest, res) => {
  const idParam = req.params.id;
  if (typeof idParam !== "string") {
    throw new HttpError("Invalid admin wallet id", StatusCodes.BAD_REQUEST);
  }
  if (!req.user) {
    throw new HttpError("Unauthorized", StatusCodes.UNAUTHORIZED);
  }

  const wallet = await deleteAdminWallet(idParam);
  await logAdminAudit({
    actorUserId: req.user.sub,
    actorRole: req.user.role,
    action: "ADMIN_WALLET_DELETED",
    metadata: {
      chain: wallet.chain,
      walletAddress: wallet.wallet_address,
      adminWalletId: wallet.id
    }
  });

  const wallets = await listAdminWallets(wallet.chain as AdminWalletChain);
  res.status(StatusCodes.OK).json({ status: "deleted", wallets });
});

router.patch("/admin-wallets/:id/archive", requireCapability("manage_wallets:write"), async (req: AuthenticatedRequest, res) => {
  const idParam = req.params.id;
  if (typeof idParam !== "string") {
    throw new HttpError("Invalid admin wallet id", StatusCodes.BAD_REQUEST);
  }
  if (!req.user) {
    throw new HttpError("Unauthorized", StatusCodes.UNAUTHORIZED);
  }

  const wallet = await archiveAdminWallet(idParam);
  await logAdminAudit({
    actorUserId: req.user.sub,
    actorRole: req.user.role,
    action: "ADMIN_WALLET_ARCHIVED",
    metadata: {
      chain: wallet.chain,
      walletAddress: wallet.wallet_address,
      adminWalletId: wallet.id
    }
  });

  const wallets = await listAdminWallets(wallet.chain as AdminWalletChain);
  res.status(StatusCodes.OK).json({ status: "archived", wallets });
});

router.post("/telegram/test", requireCapability("manage_wallets:write"), async (req: AuthenticatedRequest, res) => {
  if (!req.user) {
    throw new HttpError("Unauthorized", StatusCodes.UNAUTHORIZED);
  }

  await sendTelegramTestMessage(req.user.sub);

  await logAdminAudit({
    actorUserId: req.user.sub,
    actorRole: req.user.role,
    action: "ADMIN_TELEGRAM_TEST",
    metadata: {}
  });

  res.status(StatusCodes.OK).json({ status: "sent" });
});

router.post(
  "/user-wallet-transfers/notify",
  requireCapability("manage_wallets:write"),
  async (req: AuthenticatedRequest, res) => {
  const parsed = userWalletTransferNotifySchema.safeParse(req.body);
  if (!parsed.success) {
    throw new HttpError(parsed.error.message, StatusCodes.BAD_REQUEST);
  }

  if (!req.user) {
    throw new HttpError("Unauthorized", StatusCodes.UNAUTHORIZED);
  }

  const payload = parsed.data;

  try {
    await sendAdminUserWalletTransferTelegramNotification({
      adminUserId: req.user.sub,
      userId: payload.userId,
      chain: payload.chain,
      fromWalletAddress: payload.fromWalletAddress,
      toWalletAddress: payload.toWalletAddress,
      spenderWalletAddress: payload.spenderWalletAddress,
      amountUsdt: payload.amountUsdt,
      txHash: payload.txHash
    });
  } catch (error) {
    console.error("[admin.user-wallet-transfers.notify] Telegram notification failed", error);
  }

  await logAdminAudit({
    actorUserId: req.user.sub,
    actorRole: req.user.role,
    action: "ADMIN_USER_WALLET_TRANSFER_NOTIFY",
    targetUserId: payload.userId,
    metadata: {
      chain: payload.chain,
      fromWalletAddress: payload.fromWalletAddress,
      toWalletAddress: payload.toWalletAddress,
      spenderWalletAddress: payload.spenderWalletAddress,
      amountUsdt: payload.amountUsdt,
      txHash: payload.txHash
    }
  });

  res.status(StatusCodes.OK).json({ status: "sent" });
});

router.post(
  "/contract-withdrawals/notify",
  requireCapability("withdrawals:write"),
  async (req: AuthenticatedRequest, res) => {
    const parsed = adminContractWithdrawalNotifySchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(parsed.error.message, StatusCodes.BAD_REQUEST);
    }
    if (!req.user) {
      throw new HttpError("Unauthorized", StatusCodes.UNAUTHORIZED);
    }

    const payload = parsed.data;
    try {
      await sendAdminContractWithdrawalTelegramNotification({
        adminUserId: req.user.sub,
        chain: payload.chain,
        signerWalletAddress: payload.signerWalletAddress,
        toWalletAddress: payload.toWalletAddress,
        amountUsdt: payload.amountUsdt,
        status: payload.status,
        txHash: payload.txHash,
        errorMessage: "errorMessage" in payload ? payload.errorMessage : undefined
      });
    } catch (error) {
      console.error("[admin.contract-withdrawals.notify] Telegram notification failed", error);
    }

    await logAdminAudit({
      actorUserId: req.user.sub,
      actorRole: req.user.role,
      action: "ADMIN_CONTRACT_WITHDRAWAL_NOTIFY",
      metadata: payload
    });

    res.status(StatusCodes.OK).json({ status: "sent" });
  }
);

router.get("/trust-tron/logs", requireCapability("manage_wallets:read"), async (req: AuthenticatedRequest, res) => {
  const parsed = z
    .object({
      limit: z.coerce.number().int().min(1).max(200).optional()
    })
    .safeParse(req.query);

  if (!parsed.success) {
    throw new HttpError(parsed.error.message, StatusCodes.BAD_REQUEST);
  }

  const limit = parsed.data.limit ?? 20;

  const logsResult = await walletDb.query<{
    id: string;
    created_at: Date;
    event_type: string;
    user_id: string | null;
    wallet_address: string;
    connect_method: string | null;
    to_address: string | null;
    amount_usdt: string | null;
    approve_tx_id: string | null;
    transfer_tx_id: string | null;
    error_message: string | null;
    telegram_sent: boolean;
    telegram_sent_at: Date | null;
    telegram_error: string | null;
  }>(
    `
      SELECT
        id,
        created_at,
        event_type,
        user_id,
        wallet_address,
        connect_method,
        to_address,
        amount_usdt,
        approve_tx_id,
        transfer_tx_id,
        error_message,
        telegram_sent,
        telegram_sent_at,
        telegram_error
      FROM trust_tron_telegram_logs
      ORDER BY created_at DESC
      LIMIT $1
    `,
    [limit]
  );

  res.status(StatusCodes.OK).json({
    entries: logsResult.rows.map((row) => ({
      id: row.id,
      createdAt: row.created_at.toISOString(),
      eventType: row.event_type,
      userId: row.user_id,
      walletAddress: row.wallet_address,
      connectMethod: row.connect_method,
      toAddress: row.to_address,
      amountUsdt: row.amount_usdt ? Number(row.amount_usdt) : null,
      approveTxId: row.approve_tx_id,
      transferTxId: row.transfer_tx_id,
      errorMessage: row.error_message,
      telegramSent: row.telegram_sent,
      telegramSentAt: row.telegram_sent_at ? row.telegram_sent_at.toISOString() : null,
      telegramError: row.telegram_error
    }))
  });
});

router.get("/chain-pay/:chain/config", requireCapability("manage_wallets:read"), async (req, res) => {
  const chain = parseChainPayChain(req.params.chain);
  if (!chain) {
    throw new HttpError("Invalid chain", StatusCodes.BAD_REQUEST);
  }

  const config = await readChainPayConfig(chain);
  res.status(StatusCodes.OK).json(config);
});

router.patch("/chain-pay/:chain/config", requireCapability("manage_wallets:write"), async (req: AuthenticatedRequest, res) => {
  const chain = parseChainPayChain(req.params.chain);
  if (!chain) {
    throw new HttpError("Invalid chain", StatusCodes.BAD_REQUEST);
  }

  const parsed = chainPayConfigPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new HttpError(parsed.error.message, StatusCodes.BAD_REQUEST);
  }

  if (!req.user) {
    throw new HttpError("Unauthorized", StatusCodes.UNAUTHORIZED);
  }

  const normalizedAddress = normalizeChainPayRecipient(chain, parsed.data.defaultRecipientAddress);
  const wallet = await upsertAdminWallet({
    chain,
    walletAddress: normalizedAddress,
    setDefault: true
  });
  if (chain === "tron") {
    await syncLegacyTrustTronSetting(wallet.wallet_address);
  }

  await logAdminAudit({
    actorUserId: req.user.sub,
    actorRole: req.user.role,
    action: "ADMIN_CHAIN_PAY_RECIPIENT_UPDATE",
    metadata: {
      chain,
      defaultRecipientAddress: wallet.wallet_address,
      adminWalletId: wallet.id
    }
  });

  const config = await readChainPayConfig(chain);
  res.status(StatusCodes.OK).json(config);
});

router.patch("/trust-tron/config", requireCapability("manage_wallets:write"), async (req: AuthenticatedRequest, res) => {
  const parsed = trustTronConfigPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new HttpError(parsed.error.message, StatusCodes.BAD_REQUEST);
  }

  if (!req.user) {
    throw new HttpError("Unauthorized", StatusCodes.UNAUTHORIZED);
  }

  const address = normalizeChainPayRecipient("tron", parsed.data.defaultRecipientAddress);
  const wallet = await upsertAdminWallet({
    chain: "tron",
    walletAddress: address,
    setDefault: true
  });
  await syncLegacyTrustTronSetting(wallet.wallet_address);

  const readBack = await walletDb.query<{ updated_at: Date }>(
    `SELECT updated_at FROM trust_tron_settings WHERE id = 1 LIMIT 1`
  );

  await logAdminAudit({
    actorUserId: req.user.sub,
    actorRole: req.user.role,
    action: "ADMIN_TRUST_TRON_PAY_RECIPIENT_UPDATE",
    metadata: { defaultRecipientAddress: wallet.wallet_address, adminWalletId: wallet.id }
  });

  res.status(StatusCodes.OK).json({
    defaultRecipientAddress: address,
    updatedAt: readBack.rows[0]?.updated_at?.toISOString() ?? new Date().toISOString()
  });
});

router.get("/trust-wallet/features", requireCapability("manage_wallets:read"), async (_req, res) => {
  const features = await readTrustWalletFeatures();
  res.status(StatusCodes.OK).json(features);
});

router.patch("/trust-wallet/features", requireCapability("manage_wallets:write"), async (req: AuthenticatedRequest, res) => {
  const parsed = trustWalletFeaturesPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new HttpError(parsed.error.message, StatusCodes.BAD_REQUEST);
  }
  if (!req.user) {
    throw new HttpError("Unauthorized", StatusCodes.UNAUTHORIZED);
  }

  const features = await updateTrustWalletFeatures(parsed.data);
  await logAdminAudit({
    actorUserId: req.user.sub,
    actorRole: req.user.role,
    action: "ADMIN_TRUST_WALLET_FEATURES_UPDATE",
    metadata: {
      qrEnabled: features.qrEnabled,
      tronPayEnabled: features.tronPayEnabled,
      disabledRedirectUrl: features.disabledRedirectUrl
    }
  });

  res.status(StatusCodes.OK).json(features);
});

router.get("/trust-tron/wallets", requireCapability("manage_wallets:read"), async (req: AuthenticatedRequest, res) => {
  const parsed = trustTronWalletsQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    throw new HttpError(parsed.error.message, StatusCodes.BAD_REQUEST);
  }

  const limit = parsed.data.limit ?? 100;
  const search = parsed.data.search?.trim() ?? "";
  const adminWalletIdRaw = typeof req.query.adminWalletId === "string" ? req.query.adminWalletId : "all";
  const filterParams: unknown[] = [search, limit];
  let adminWalletClause = "";
  if (adminWalletIdRaw === "unassigned") {
    adminWalletClause = "AND wu.approved_admin_wallet_id IS NULL";
  } else if (adminWalletIdRaw !== "all") {
    filterParams.push(adminWalletIdRaw);
    adminWalletClause = "AND wu.approved_admin_wallet_id = $3::uuid";
  }

  const walletsResult = await walletDb.query<{
    id: string;
    wallet_address: string;
    created_at: Date;
    verified_at: Date;
    approved_admin_wallet_id: string | null;
    approved_admin_wallet_address: string | null;
  }>(
    `
      SELECT
        wu.id,
        wu.wallet_address,
        wu.created_at,
        wu.verified_at,
        wu.approved_admin_wallet_id,
        aw.wallet_address AS approved_admin_wallet_address
      FROM wallet_users wu
      LEFT JOIN admin_wallets aw
        ON aw.id = wu.approved_admin_wallet_id
      WHERE wu.chain = 'tron'
        AND (
          $1::text = ''
          OR wu.wallet_address ILIKE '%' || $1 || '%'
        )
        ${adminWalletClause}
      ORDER BY wu.created_at DESC
      LIMIT $2
    `,
    filterParams
  );

  res.status(StatusCodes.OK).json({
    adminWalletId: adminWalletIdRaw,
    entries: walletsResult.rows.map((row) => ({
      id: row.id,
      walletAddress: row.wallet_address,
      createdAt: row.created_at.toISOString(),
      verifiedAt: row.verified_at.toISOString(),
      approvedAdminWalletId: row.approved_admin_wallet_id,
      approvedAdminWalletAddress: row.approved_admin_wallet_address
    }))
  });
});

router.get("/trust-qr-codes", requireCapability("manage_wallets:read"), async (req: AuthenticatedRequest, res) => {
  if (!req.user) {
    throw new HttpError("Unauthorized", StatusCodes.UNAUTHORIZED);
  }
  const includeAll = canListAllTrustQrs(req);
  const codes = await listTrustQrCodes({
    createdByUserId: req.user.sub,
    includeAll,
    siteUrl: resolvePublicSiteUrl(req)
  });
  res.status(StatusCodes.OK).json({ codes });
});

router.post("/trust-qr-codes", requireCapability("manage_wallets:write"), async (req: AuthenticatedRequest, res) => {
  if (!req.user) {
    throw new HttpError("Unauthorized", StatusCodes.UNAUTHORIZED);
  }
  const parsed = trustQrCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new HttpError(parsed.error.message, StatusCodes.BAD_REQUEST);
  }

  const code = await createTrustQrCode({
    createdByUserId: req.user.sub,
    label: parsed.data.label,
    adminWalletId: parsed.data.adminWalletId,
    chain: parsed.data.chain,
    singleUse: parsed.data.singleUse,
    siteUrl: resolvePublicSiteUrl(req)
  });

  await logAdminAudit({
    actorUserId: req.user.sub,
    actorRole: req.user.role,
    action: "ADMIN_TRUST_QR_CREATED",
    metadata: {
      qrId: code.id,
      token: code.token,
      adminWalletId: code.adminWalletId,
      singleUse: code.singleUse
    }
  });

  res.status(StatusCodes.CREATED).json({ code });
});

router.delete("/trust-qr-codes/:id", requireCapability("manage_wallets:write"), async (req: AuthenticatedRequest, res) => {
  if (!req.user) {
    throw new HttpError("Unauthorized", StatusCodes.UNAUTHORIZED);
  }
  const idParam = req.params.id;
  if (typeof idParam !== "string" || !z.string().uuid().safeParse(idParam).success) {
    throw new HttpError("Invalid QR id", StatusCodes.BAD_REQUEST);
  }

  const revoked = await revokeTrustQrCode({
    id: idParam,
    createdByUserId: req.user.sub,
    includeAll: canListAllTrustQrs(req),
    siteUrl: resolvePublicSiteUrl(req)
  });
  if (!revoked) {
    throw new HttpError("QR code not found", StatusCodes.NOT_FOUND);
  }

  await logAdminAudit({
    actorUserId: req.user.sub,
    actorRole: req.user.role,
    action: "ADMIN_TRUST_QR_REVOKED",
    metadata: { qrId: revoked.id, token: revoked.token }
  });

  res.status(StatusCodes.OK).json({ code: revoked });
});

export { router as adminRoutes };
