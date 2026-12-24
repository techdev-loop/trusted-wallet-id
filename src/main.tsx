// Polyfill Buffer and process for browser environments
import { Buffer } from 'buffer';

type BrowserProcess = {
  env: Record<string, string | undefined>;
  version: string;
  versions: Record<string, string>;
  browser: boolean;
};

type PolyfillTarget = {
  Buffer?: typeof Buffer;
  process?: BrowserProcess;
};

const globalScope = globalThis as unknown as PolyfillTarget;

if (typeof window !== 'undefined') {
  (window as unknown as PolyfillTarget).Buffer = Buffer;
}
globalScope.Buffer = Buffer;
if (typeof global !== 'undefined') {
  (global as unknown as PolyfillTarget).Buffer = Buffer;
}

const browserProcess: BrowserProcess = {
  env: {},
  version: '',
  versions: {},
  browser: true,
};

if (typeof window !== 'undefined' && typeof (window as unknown as PolyfillTarget).process === 'undefined') {
  (window as unknown as PolyfillTarget).process = browserProcess;
}
if (typeof globalScope.process === 'undefined') {
  globalScope.process = browserProcess;
}

import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import "@solana/wallet-adapter-react-ui/styles.css";

createRoot(document.getElementById("root")!).render(<App />);
