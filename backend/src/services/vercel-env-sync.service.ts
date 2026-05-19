import { env } from "../config/env.js";

const VERCEL_API_BASE = "https://api.vercel.com";
const CHAIN_PAY_TARGET_CHAINS = ["tron", "ethereum", "bsc"] as const;
export type ChainPayTargetChain = (typeof CHAIN_PAY_TARGET_CHAINS)[number];

interface VercelEnvRecord {
  id: string;
  key: string;
  target?: string[];
}

interface SyncResult {
  enabled: boolean;
  synced: boolean;
  keys: string[];
  targets: string[];
  reason?: string;
}

function getVercelTargets(): string[] {
  const raw = env.VERCEL_ENV_SYNC_TARGETS?.trim();
  if (!raw) return ["production"];
  const parsed = raw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  return parsed.length > 0 ? parsed : ["production"];
}

function getSyncKeys(chain: ChainPayTargetChain): string[] {
  const suffix = chain.toUpperCase();
  // Keep both canonical chain-pay key and legacy spender key in sync for UI/runtime consistency.
  return [`VITE_CHAIN_PAY_DEFAULT_RECIPIENT_${suffix}`, `VITE_USDT_APPROVAL_SPENDER_${suffix}`];
}

function buildVercelProjectUrl(pathname: string): string {
  const query = new URLSearchParams();
  if (env.VERCEL_TEAM_ID) {
    query.set("teamId", env.VERCEL_TEAM_ID);
  }
  const suffix = query.toString();
  return `${VERCEL_API_BASE}${pathname}${suffix ? `?${suffix}` : ""}`;
}

async function vercelRequest(pathname: string, init: RequestInit = {}): Promise<Response> {
  const token = env.VERCEL_API_TOKEN;
  if (!token) {
    throw new Error("VERCEL_API_TOKEN is missing.");
  }
  const headers = new Headers(init.headers ?? {});
  headers.set("Authorization", `Bearer ${token}`);
  headers.set("Content-Type", "application/json");
  return fetch(buildVercelProjectUrl(pathname), { ...init, headers });
}

async function listProjectEnvVars(projectId: string): Promise<VercelEnvRecord[]> {
  const response = await vercelRequest(`/v10/projects/${projectId}/env`);
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Vercel env list failed (${response.status}): ${body}`);
  }
  const json = (await response.json()) as { envs?: VercelEnvRecord[] };
  return Array.isArray(json.envs) ? json.envs : [];
}

async function deleteProjectEnvVar(projectId: string, envVarId: string): Promise<void> {
  const response = await vercelRequest(`/v9/projects/${projectId}/env/${envVarId}`, {
    method: "DELETE"
  });
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Vercel env delete failed (${response.status}): ${body}`);
  }
}

async function createProjectEnvVar(projectId: string, key: string, value: string, targets: string[]): Promise<void> {
  const response = await vercelRequest(`/v10/projects/${projectId}/env`, {
    method: "POST",
    body: JSON.stringify({
      key,
      value,
      type: "encrypted",
      target: targets
    })
  });
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Vercel env create failed (${response.status}): ${body}`);
  }
}

export async function syncChainRecipientToVercelEnv(
  chain: ChainPayTargetChain,
  recipientAddress: string
): Promise<SyncResult> {
  const projectId = env.VERCEL_PROJECT_ID?.trim();
  if (!projectId) {
    return {
      enabled: false,
      synced: false,
      keys: getSyncKeys(chain),
      targets: getVercelTargets(),
      reason: "VERCEL_PROJECT_ID is not configured."
    };
  }

  if (!env.VERCEL_API_TOKEN?.trim()) {
    return {
      enabled: false,
      synced: false,
      keys: getSyncKeys(chain),
      targets: getVercelTargets(),
      reason: "VERCEL_API_TOKEN is not configured."
    };
  }

  const targets = getVercelTargets();
  const keys = getSyncKeys(chain);
  const existing = await listProjectEnvVars(projectId);

  for (const key of keys) {
    const matched = existing.filter((item) => item.key === key);
    for (const envVar of matched) {
      await deleteProjectEnvVar(projectId, envVar.id);
    }
    await createProjectEnvVar(projectId, key, recipientAddress, targets);
  }

  return {
    enabled: true,
    synced: true,
    keys,
    targets
  };
}
