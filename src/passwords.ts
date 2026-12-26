import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify<string, Buffer, number, ScryptOptions, Buffer>(scrypt);

interface ScryptParams {
  N: number;
  r: number;
  p: number;
}

/** Used for new hashes. Existing hashes keep the parameters stored with them. */
const currentParams: ScryptParams = { N: 2 ** 17, r: 8, p: 1 };
const saltLength = 16;
const keyLength = 32;

function deriveKey(password: string, salt: Buffer, length: number, params: ScryptParams) {
  // scrypt needs a little over 128 * N * r bytes, which exceeds Node's default maxmem.
  return scryptAsync(password, salt, length, { ...params, maxmem: 256 * params.N * params.r });
}

/** Returns `scrypt$N$r$p$salt$key`, with the salt and key in base64. */
export async function hashPassword(password: string): Promise<string> {
  const { N, r, p } = currentParams;
  const salt = randomBytes(saltLength);
  const key = await deriveKey(password, salt, keyLength, currentParams);
  return ["scrypt", N, r, p, salt.toString("base64"), key.toString("base64")].join("$");
}

export async function verifyPassword(password: string, passwordHash: string): Promise<boolean> {
  const [, N, r, p, salt, key] = passwordHash.split("$");
  const expected = Buffer.from(key, "base64");
  const params = { N: Number(N), r: Number(r), p: Number(p) };
  const actual = await deriveKey(password, Buffer.from(salt, "base64"), expected.length, params);
  return timingSafeEqual(actual, expected);
}
