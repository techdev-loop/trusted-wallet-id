/**
 * Live smoke test: Tron WalletConnect pairing URI generation.
 * Does not require a wallet approval — only verifies relay + namespaces.
 */
import { UniversalProvider } from "@walletconnect/universal-provider";

const projectId = process.env.VITE_WALLETCONNECT_PROJECT_ID?.trim();
if (!projectId) {
  console.error("FAIL missing VITE_WALLETCONNECT_PROJECT_ID");
  process.exit(1);
}

const namespaces = {
  tron: {
    chains: ["tron:0x2b6653dc"],
    methods: ["tron_signTransaction", "tron_signMessage"],
    events: [],
  },
};

const optionalNamespaces = {
  tron: {
    chains: ["tron:0x2b6653dc", "tron:728126428"],
    methods: ["tron_signTransaction", "tron_signMessage"],
    events: [],
  },
};

const provider = await UniversalProvider.init({
  projectId,
  customStoragePrefix: "fiulink-tron-smoke",
  metadata: {
    name: "FIU ID smoke",
    description: "Tron WC pairing smoke test",
    url: "https://www.fiulink.com",
    icons: ["https://www.fiulink.com/apple-touch-icon.png"],
  },
});

const uri = await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error("timeout waiting for display_uri")), 25000);
  provider.on("display_uri", (value) => {
    clearTimeout(timer);
    resolve(value);
  });
  provider
    .connect({ namespaces, optionalNamespaces })
    .then(() => {
      /* pairing waits for wallet; we only need the URI */
    })
    .catch((err) => {
      // Expected if we abort after URI; ignore unless URI never arrived.
      if (!String(err?.message || err).toLowerCase().includes("timeout")) {
        /* keep waiting for URI */
      }
    });
});

const text = String(uri || "");
if (!text.startsWith("wc:")) {
  console.error("FAIL pairing URI is not a wc: URI", text.slice(0, 40));
  process.exit(1);
}

console.log("PASS tron WC pairing URI generated");
console.log("uriPrefix", text.slice(0, 12));
console.log("uriLength", text.length);
process.exit(0);
