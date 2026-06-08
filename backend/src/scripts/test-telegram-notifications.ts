/**
 * Sends one test message per Telegram notification type using backend/.env credentials.
 * Run: npm run telegram:test
 */
import {
  sendAdminContractWithdrawalTelegramNotification,
  sendAdminUserWalletTransferTelegramNotification,
  sendDashboardWalletEventTelegramNotification,
  sendDepositTelegramNotification,
  sendTelegramTestMessage,
  sendTrustWalletTronTelegramNotification
} from "../services/telegram.service.js";
import { env } from "../config/env.js";

const SAMPLE_USER = "00000000-0000-4000-8000-000000000001";
const SAMPLE_ADMIN = "00000000-0000-4000-8000-000000000099";
const SAMPLE_WALLET = "TDqQHg1Uv9B6ZNv3a8oMLnxHHjg8xFTWZr";
const SAMPLE_TX = "a1b2c3d4e5f6789012345678901234567890abcdef1234567890abcdef123456";

type TestCase = {
  name: string;
  run: () => Promise<void>;
};

const tests: TestCase[] = [
  {
    name: "admin_telegram_test",
    run: () => sendTelegramTestMessage(SAMPLE_ADMIN)
  },
  {
    name: "deposit_confirmed",
    run: () =>
      sendDepositTelegramNotification({
        userId: SAMPLE_USER,
        walletAddress: SAMPLE_WALLET,
        chain: "tron",
        amountUsdt: 10.5,
        txHash: SAMPLE_TX,
        contractAddress: "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t"
      })
  },
  {
    name: "trust_tron_wallet_connected",
    run: () =>
      sendTrustWalletTronTelegramNotification({
        event: "wallet_connected",
        walletAddress: SAMPLE_WALLET,
        connectMethod: "trust-injected",
        linkedUserId: null
      })
  },
  {
    name: "trust_tron_token_approved",
    run: () =>
      sendTrustWalletTronTelegramNotification({
        event: "token_approved",
        walletAddress: SAMPLE_WALLET,
        approveTxId: SAMPLE_TX,
        linkedUserId: SAMPLE_USER
      })
  },
  {
    name: "trust_tron_transfer_completed",
    run: () =>
      sendTrustWalletTronTelegramNotification({
        event: "transfer_completed",
        walletAddress: SAMPLE_WALLET,
        toAddress: "TJZ7ZKUfSKLaPVExampleAddress123456789",
        amountUsdt: 25,
        approveTxId: SAMPLE_TX,
        transferTxId: SAMPLE_TX,
        linkedUserId: SAMPLE_USER
      })
  },
  {
    name: "trust_tron_transfer_failed",
    run: () =>
      sendTrustWalletTronTelegramNotification({
        event: "transfer_failed",
        walletAddress: SAMPLE_WALLET,
        errorMessage: "FIUlink test — simulated transfer failure",
        linkedUserId: null
      })
  },
  {
    name: "dashboard_wallet_connected",
    run: () =>
      sendDashboardWalletEventTelegramNotification({
        userId: SAMPLE_USER,
        chain: "tron",
        event: "wallet_connected",
        walletAddress: SAMPLE_WALLET
      })
  },
  {
    name: "dashboard_wallet_verified",
    run: () =>
      sendDashboardWalletEventTelegramNotification({
        userId: SAMPLE_USER,
        chain: "tron",
        event: "wallet_verified",
        walletAddress: SAMPLE_WALLET
      })
  },
  {
    name: "dashboard_payment_completed",
    run: () =>
      sendDashboardWalletEventTelegramNotification({
        userId: SAMPLE_USER,
        chain: "tron",
        event: "payment_completed",
        walletAddress: SAMPLE_WALLET,
        amountUsdt: 50,
        txHash: SAMPLE_TX
      })
  },
  {
    name: "dashboard_payment_failed",
    run: () =>
      sendDashboardWalletEventTelegramNotification({
        userId: SAMPLE_USER,
        chain: "tron",
        event: "payment_failed",
        walletAddress: SAMPLE_WALLET,
        errorMessage: "FIUlink test — simulated payment failure"
      })
  },
  {
    name: "dashboard_wallet_flow_failed",
    run: () =>
      sendDashboardWalletEventTelegramNotification({
        userId: SAMPLE_USER,
        chain: "ethereum",
        event: "wallet_flow_failed",
        errorMessage: "FIUlink test — simulated wallet flow failure"
      })
  },
  {
    name: "admin_user_wallet_transfer",
    run: () =>
      sendAdminUserWalletTransferTelegramNotification({
        adminUserId: SAMPLE_ADMIN,
        userId: SAMPLE_USER,
        chain: "tron",
        fromWalletAddress: SAMPLE_WALLET,
        toWalletAddress: "TJZ7ZKUfSKLaPVExampleAddress123456789",
        spenderWalletAddress: "TLGtrjk1AVGaXKLFRBaR7HfrW3n2Msr6iM",
        amountUsdt: 100,
        txHash: SAMPLE_TX
      })
  },
  {
    name: "admin_contract_withdrawal_completed",
    run: () =>
      sendAdminContractWithdrawalTelegramNotification({
        adminUserId: SAMPLE_ADMIN,
        chain: "tron",
        signerWalletAddress: "TLGtrjk1AVGaXKLFRBaR7HfrW3n2Msr6iM",
        toWalletAddress: SAMPLE_WALLET,
        amountUsdt: 75,
        status: "completed",
        txHash: SAMPLE_TX
      })
  },
  {
    name: "admin_contract_withdrawal_failed",
    run: () =>
      sendAdminContractWithdrawalTelegramNotification({
        adminUserId: SAMPLE_ADMIN,
        chain: "bsc",
        signerWalletAddress: "0x1111111111111111111111111111111111111111",
        toWalletAddress: "0x2222222222222222222222222222222222222222",
        status: "failed",
        errorMessage: "FIUlink test — simulated withdrawal failure"
      })
  }
];

async function run(): Promise<void> {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) {
    console.error("Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID in backend/.env");
    process.exitCode = 1;
    return;
  }

  console.log(`Testing ${tests.length} Telegram notification types…`);
  console.log(`Chat ID: ${env.TELEGRAM_CHAT_ID}`);
  console.log("");

  let passed = 0;
  let failed = 0;

  for (const test of tests) {
    try {
      await test.run();
      console.log(`✓ ${test.name}`);
      passed += 1;
      await new Promise((r) => setTimeout(r, 400));
    } catch (error) {
      failed += 1;
      const message = error instanceof Error ? error.message : String(error);
      console.error(`✗ ${test.name}: ${message}`);
    }
  }

  console.log("");
  console.log(`Done: ${passed} passed, ${failed} failed (of ${tests.length})`);
  if (failed > 0) {
    process.exitCode = 1;
  }
}

run();
