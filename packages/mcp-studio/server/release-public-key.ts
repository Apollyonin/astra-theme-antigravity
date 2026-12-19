// Pinned Ed25519 release-signing public key (SPKI PEM body, base64).
// Only the matching private key can sign ad-astra-manifest.json for a release.
// Rotating the trust anchor requires shipping a release that is signed under the
// currently pinned key; this constant is intentionally not configurable at runtime.
export const RELEASE_PUBLIC_KEY_SPKI_BASE64 =
  'MCowBQYDK2VwAyEAfiyn61OmThx7xMjW0ReEkEwPQA3m9k5P5bZkFKz2Cdg=';