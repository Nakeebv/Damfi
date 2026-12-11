import { CIRCLE_ASSETS, circleNetworks, type CircleAssetCode } from "./circle/catalog";

/**
 * Customer-facing crypto catalogue. It is derived from the Circle networks this
 * application actually configures, not from a provider sandbox dump. A network
 * is shown only because Circle supports it for the asset; the customer still
 * needs a real generated address before receiving.
 */
export type CryptoAsset = {
  code: string;
  name: string;
  kind: "stable" | "crypto";
  decimals: number;
  networks: string[];
};

export const CRYPTO_ASSETS: CryptoAsset[] = (Object.keys(CIRCLE_ASSETS) as CircleAssetCode[])
  .filter((code) => CIRCLE_ASSETS[code].ledgerCompatible && CIRCLE_ASSETS[code].enabled)
  .map((code) => {
    const asset = CIRCLE_ASSETS[code];
    return {
      code: asset.code,
      name: asset.name,
      kind: "stable",
      decimals: asset.decimals,
      networks: circleNetworks()
        .filter((network) => asset.networks.includes(network.id))
        .map((network) => network.label),
    };
  });

export const CRYPTO_ASSET_BY_CODE = Object.fromEntries(CRYPTO_ASSETS.map((asset) => [asset.code, asset]));
export const CRYPTO_NETWORK_COUNT = CRYPTO_ASSETS.reduce((total, asset) => total + asset.networks.length, 0);
