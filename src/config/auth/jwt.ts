/** @format */

import { Env } from "@/env.ts";
import { type AccountType } from "@db/schema/role.ts";
import { createPublicKey } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  SignJWT,
  jwtVerify,
  importPKCS8,
  importSPKI,
  type JWTPayload,
  type JWTVerifyOptions,
} from "jose";

const ACCESS_TOKEN_TTL = "15m";

export const JWT_ALG = "RS256";
export const JWT_KID = "edokita-api-key-1";
export const JWT_ISSUER = "e-dokita";
export const JWT_AUDIENCE = "e-dokita-api";

export interface JwtPayload extends JWTPayload {
  userId: string;
  accountType: AccountType;
  email: string;
  sessionEpoch?: number;
}

const JwtVerifyOptions: JWTVerifyOptions = {
  issuer: JWT_ISSUER,
  audience: JWT_AUDIENCE,
};

function readPem(value: string | undefined, file: string): string | null {
  if (value && value.trim().length > 0) return value.replace(/\\n/g, "\n");
  const filePath = path.join(process.cwd(), file);
  return fs.existsSync(filePath) ? fs.readFileSync(filePath, "utf8") : null;
}

let privateKeyPromise: Promise<CryptoKey> | null = null;

function loadPrivateKey(): Promise<CryptoKey> {
  if (!privateKeyPromise) {
    privateKeyPromise = (async () => {
      const pem = readPem(Env.APP_JWT_PRIVATE_KEY, "private-key.pem");
      if (!pem) {
        throw new Error(
          "Missing JWT private key: set APP_JWT_PRIVATE_KEY or add private-key.pem",
        );
      }
      return importPKCS8(pem, JWT_ALG);
    })().catch((e) => {
      privateKeyPromise = null;
      throw e;
    });
  }
  return privateKeyPromise;
}

let publicKeyPromise: Promise<CryptoKey> | null = null;

function loadPublicKey(): Promise<CryptoKey> {
  if (!publicKeyPromise) {
    publicKeyPromise = (async () => {
      const pem = readPem(Env.APP_JWT_PUBLIC_KEY, "public-key.pem");
      if (pem) return importSPKI(pem, JWT_ALG);
      const privatePem = readPem(Env.APP_JWT_PRIVATE_KEY, "private-key.pem");
      if (!privatePem) {
        throw new Error(
          "Missing JWT public key: set APP_JWT_PUBLIC_KEY, add public-key.pem, or provide a private key",
        );
      }
      const derived = createPublicKey(privatePem)
        .export({ type: "spki", format: "pem" })
        .toString();
      return importSPKI(derived, JWT_ALG);
    })();
  }
  return publicKeyPromise;
}

export const signJwt = async (payload: JwtPayload): Promise<string> => {
  return new SignJWT({
    userId: payload.userId,
    accountType: payload.accountType,
    email: payload.email,
    sessionEpoch: payload.sessionEpoch ?? 0,
  })
    .setProtectedHeader({ alg: JWT_ALG, kid: JWT_KID })
    .setSubject(payload.userId)
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(ACCESS_TOKEN_TTL)
    .sign(await loadPrivateKey());
};

export async function verifyJwt(token: string): Promise<JwtPayload> {
  const { payload } = await jwtVerify(
    token,
    await loadPublicKey(),
    JwtVerifyOptions,
  );
  return payload as JwtPayload;
}
