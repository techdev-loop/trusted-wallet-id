import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  base: "/",
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      // Polyfill Buffer for browser environments
      buffer: "buffer",
    },
    // WalletConnectAdapter nests Reown 1.7.x while the app uses 1.8.x.
    // Two copies register the same custom elements against different
    // controller stores, which leaves the WalletConnect window empty.
    dedupe: [
      "@reown/appkit",
      "@reown/appkit-adapter-wagmi",
      "@reown/appkit-common",
      "@reown/appkit-controllers",
      "@reown/appkit-pay",
      "@reown/appkit-polyfills",
      "@reown/appkit-scaffold-ui",
      "@reown/appkit-ui",
      "@reown/appkit-utils",
      "@reown/appkit-wallet",
    ],
  },
  define: {
    // Polyfill Buffer and global for browser environments
    global: "globalThis",
    "process.env": {},
  },
  optimizeDeps: {
    esbuildOptions: {
      define: {
        global: "globalThis",
      },
    },
    include: ["buffer"],
  },
  build: {
    commonjsOptions: {
      transformMixedEsModules: true,
    },
    rollupOptions: {
      output: {
        manualChunks: undefined,
      },
    },
  },
}));
