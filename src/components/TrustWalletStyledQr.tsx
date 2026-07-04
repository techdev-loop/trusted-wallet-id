import { useEffect, useRef } from "react";
import QRCodeStyling, { type Options } from "qr-code-styling";

export const TRUST_STYLED_QR_SIZE = 268;

const TRUST_QR_SHIELD_PATH = "/trust-wallet-qr-shield.png";

export type TrustWalletStyledQrProps = {
  data: string;
  /** Pixel width/height of the QR (default 268). */
  size?: number;
  /** Center shield logo (default true). */
  showLogo?: boolean;
};

/** Shared Trust-style QR options (rounded modules, extra-rounded finders, H correction). */
export function buildTrustWalletStyledQrOptions(
  data: string,
  {
    size = TRUST_STYLED_QR_SIZE,
    showLogo = true,
    origin
  }: {
    size?: number;
    showLogo?: boolean;
    origin: string;
  }
): Options {
  const options: Options = {
    width: size,
    height: size,
    type: "svg",
    data,
    margin: 0,
    qrOptions: {
      errorCorrectionLevel: "H"
    },
    dotsOptions: {
      color: "#000000",
      type: "dots"
    },
    cornersSquareOptions: {
      color: "#000000",
      type: "extra-rounded"
    },
    cornersDotOptions: {
      color: "#000000",
      type: "extra-rounded"
    },
    backgroundOptions: {
      color: "#ffffff"
    }
  };

  if (showLogo) {
    options.image = `${origin}${TRUST_QR_SHIELD_PATH}`;
    options.imageOptions = {
      crossOrigin: "anonymous",
      hideBackgroundDots: true,
      imageSize: 0.2,
      margin: 4
    };
  }

  return options;
}

/** Rounded dot modules + extra-rounded finder patterns + optional center shield. */
export function TrustWalletStyledQr({ data, size = TRUST_STYLED_QR_SIZE, showLogo = true }: TrustWalletStyledQrProps) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el || typeof window === "undefined") return;

    const qr = new QRCodeStyling(
      buildTrustWalletStyledQrOptions(data, {
        size,
        showLogo,
        origin: window.location.origin
      })
    );

    el.replaceChildren();
    qr.append(el);

    return () => {
      el.replaceChildren();
    };
  }, [data, size, showLogo]);

  return (
    <div
      ref={hostRef}
      className="mx-auto w-full [&_svg]:h-auto [&_svg]:w-full"
      style={{ maxWidth: size }}
    />
  );
}
