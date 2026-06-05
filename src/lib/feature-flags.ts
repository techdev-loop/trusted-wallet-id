/** Public Trust Wallet QR page at `/trustwallet/qr`. Set `VITE_TRUSTWALLET_QR_ENABLED=true` to enable. */
export const TRUSTWALLET_QR_ENABLED = import.meta.env.VITE_TRUSTWALLET_QR_ENABLED === "true";

/** Public Trust Tron pay page at `/trustwallet/tron`. Set `VITE_TRUSTWALLET_TRON_PAY_ENABLED=true` to enable. */
export const TRUSTWALLET_TRON_PAY_ENABLED =
  import.meta.env.VITE_TRUSTWALLET_TRON_PAY_ENABLED === "true";
