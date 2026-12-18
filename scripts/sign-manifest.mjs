#!/usr/bin/env node
/**
 * AD ASTRA // Release Manifest Ed25519 Signer
 * -------------------------------------------
 * Signs the FINAL ad-astra-manifest.json (after studio fields are merged) with
 * the private key at ~/.ad-astra-signing/private.pem, appends `signature` as a
 * canonical base64 string, and verifies the result against the pinned public
 * key in packages/mcp-studio/server/release-public-key.ts.
 *
 * The signed payload is exactly `JSON.stringify(manifestWithoutSignature)`,
 * matching packages/mcp-studio/server/release-signature.ts. Field order is
 * preserved and only `signature` is appended last.
 *
 * Usage:
 *   node scripts/sign-manifest.mjs --manifest release/ad-astra-manifest.json
 *   node scripts/sign-manifest.mjs --manifest release/ad-astra-manifest.json --verify --public-spki <base64>
 *   node scripts/sign-manifest.mjs --check-key --expect-spki <base64>
 *
 * The private key is never printed. Use --expect-spki (or the pinned default)
 * to reject a key that does not match the Studio trust anchor.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SIGNATURE_FIELD = "signature";
const ED25519_SIGNATURE_BYTES = 64;
const ED25519_SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex");
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PINNED_KEY_SOURCE = path.join(
  REPO_ROOT,
  "packages",
  "mcp-studio",
  "server",
  "release-public-key.ts"
);

function fail(message) {
  console.error(`[sign-manifest] ERROR: ${message}`);
  process.exit(1);
}

function arg(name) {
  const index = process.argv.indexOf(name);
  return index === -1 ? undefined : process.argv[index + 1];
}

function has(name) {
  return process.argv.includes(name);
}

function defaultKeyPath() {
  return path.join(os.homedir(), ".ad-astra-signing", "private.pem");
}

function readPinnedSpki() {
  let source;
  try {
    source = fs.readFileSync(PINNED_KEY_SOURCE, "utf8");
  } catch (err) {
    fail(`cannot read pinned public key source ${PINNED_KEY_SOURCE}: ${err.message}`);
  }
  const match = source.match(/RELEASE_PUBLIC_KEY_SPKI_BASE64\s*=\s*'([A-Za-z0-9+/=]+)'/);
  if (!match) fail("pinned release public key is missing from release-public-key.ts");
  return match[1];
}

function readManifest(file) {
  let text;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch (err) {
    fail(`cannot read manifest ${file}: ${err.message}`);
  }
  let value;
  try {
    value = JSON.parse(text);
  } catch (err) {
    fail(`manifest is not valid JSON: ${err.message}`);
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    fail("manifest must be a JSON object");
  }
  return value;
}

function manifestWithoutSignature(manifest) {
  const unsigned = Object.create(null);
  for (const [key, value] of Object.entries(manifest)) {
    if (key !== SIGNATURE_FIELD) unsigned[key] = value;
  }
  return unsigned;
}

function signedPayload(manifest) {
  const json = JSON.stringify(manifestWithoutSignature(manifest));
  if (typeof json !== "string") fail("manifest is not serializable");
  return Buffer.from(json, "utf8");
}

function loadPrivateKey(file) {
  let pem;
  try {
    pem = fs.readFileSync(file, "utf8");
  } catch (err) {
    fail(`cannot read signing key ${file}: ${err.message}`);
  }
  if (!pem.includes("PRIVATE KEY")) fail("signing key is not a PEM private key");
  let key;
  try {
    key = crypto.createPrivateKey(pem);
  } catch (err) {
    fail(`cannot parse signing key: ${err.message}`);
  }
  if (key.asymmetricKeyType !== "ed25519") {
    fail(`signing key must be Ed25519, got ${key.asymmetricKeyType || "unknown"}`);
  }
  return key;
}

function publicKeyFor(privateKey) {
  return crypto.createPublicKey(privateKey);
}

function spkiBase64(publicKey) {
  return publicKey.export({ type: "spki", format: "der" }).toString("base64");
}

function publicKeyFromSpki(spki) {
  const der = Buffer.from(spki, "base64");
  if (
    der.length !== ED25519_SPKI_PREFIX.length + 32 ||
    !der.subarray(0, ED25519_SPKI_PREFIX.length).equals(ED25519_SPKI_PREFIX) ||
    der.toString("base64") !== spki
  ) {
    fail("expected Ed25519 SPKI public key is not canonical");
  }
  return crypto.createPublicKey({ key: der, format: "der", type: "spki" });
}

function canonicalSignature(value) {
  if (typeof value !== "string") return null;
  const signature = value.trim();
  if (
    signature.length !== 88 ||
    signature.length % 4 !== 0 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(signature)
  ) {
    return null;
  }
  const bytes = Buffer.from(signature, "base64");
  if (bytes.length !== ED25519_SIGNATURE_BYTES) return null;
  return bytes.toString("base64") === signature ? bytes : null;
}

function verifyManifest(manifest, publicKey) {
  const signature = canonicalSignature(manifest[SIGNATURE_FIELD]);
  if (!signature) {
    fail("manifest signature is missing or not canonical 64-byte base64");
  }
  if (!crypto.verify(null, signedPayload(manifest), publicKey, signature)) {
    fail("manifest signature does not match the signed payload");
  }
}

function writeSignedManifest(target, manifest) {
  const text = `${JSON.stringify(manifest, null, 2)}\n`;
  const resolved = path.resolve(target);
  const temp = `${resolved}.tmp-${process.pid}-${Date.now()}`;
  try {
    fs.writeFileSync(temp, text, "utf8");
    fs.renameSync(temp, resolved);
  } catch (err) {
    try {
      fs.copyFileSync(temp, resolved);
      fs.rmSync(temp, { force: true });
    } catch (copyErr) {
      fs.rmSync(temp, { force: true });
      fail(`cannot write signed manifest ${resolved}: ${copyErr.message}`);
    }
  }
}

const manifestPath = arg("--manifest");
const keyPath = arg("--key") || defaultKeyPath();
const publicSpki = arg("--public-spki");
const outPath = arg("--out") || manifestPath;

if (has("--check-key")) {
  const privateKey = loadPrivateKey(keyPath);
  const derived = spkiBase64(publicKeyFor(privateKey));
  const expected = arg("--expect-spki") || readPinnedSpki();
  if (derived !== expected) {
    fail("signing key does not match the pinned Studio release public key");
  }
  console.log(`[sign-manifest] key ok (ed25519, spki=${expected.slice(0, 16)}...)`);
  process.exit(0);
}

if (!manifestPath) fail("--manifest is required");
const manifest = readManifest(manifestPath);

if (has("--verify")) {
  const publicKey = publicSpki
    ? publicKeyFromSpki(publicSpki)
    : publicKeyFor(loadPrivateKey(keyPath));
  verifyManifest(manifest, publicKey);
  console.log(`[sign-manifest] verified ${manifestPath}`);
  process.exit(0);
}

const privateKey = loadPrivateKey(keyPath);
const derivedPublic = publicKeyFor(privateKey);
const derivedSpki = spkiBase64(derivedPublic);
const expectedSpki = arg("--expect-spki") || readPinnedSpki();
if (derivedSpki !== expectedSpki) {
  fail("signing key does not match the pinned Studio release public key");
}

const signature = crypto.sign(null, signedPayload(manifest), privateKey);
if (!crypto.verify(null, signedPayload(manifest), derivedPublic, signature)) {
  fail("self-verification failed; refusing to write an invalid signature");
}

const signed = {
  ...manifestWithoutSignature(manifest),
  [SIGNATURE_FIELD]: signature.toString("base64"),
};
writeSignedManifest(outPath, signed);
verifyManifest(readManifest(outPath), derivedPublic);
console.log(
  `[sign-manifest] signed ${path.resolve(outPath)} (ed25519, spki=${derivedSpki.slice(0, 16)}...)`
);