import { describe, expect, it } from "vitest";
import tauriConfig from "../../../src-tauri/tauri.conf.json";
import { assistantLogoSrc } from "../assistantLogos";

function imageSources(): string[] {
  return [
    ...tauriConfig.app.security.csp["img-src"].split(/\s+/),
    ...tauriConfig.app.security.devCsp["img-src"].split(/\s+/),
  ];
}

describe("assistant icon CSP", () => {
  it("allows every remote assistant logo host", () => {
    const sources = imageSources();
    const remoteLogoOrigins = Object.values(assistantLogoSrc)
      .filter((src) => src.startsWith("https://"))
      .map((src) => new URL(src).origin);

    for (const origin of remoteLogoOrigins) {
      expect(sources).toContain(origin);
    }
  });
});
