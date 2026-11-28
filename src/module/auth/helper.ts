/** @format */

import { db as defaultDb } from "@db/db.ts";
import type { DbClient } from "@db/transaction.ts";
import { passwordResetTokens, refreshTokens } from "@db/schema/auth.ts";
import { patientProfiles } from "@db/schema/patient.ts";
import * as APIError from "@error/APIError.ts";
import type { Result } from "@shared/types.ts";
import asError from "@shared/error/as-error.ts";
import { signJwt, type JwtPayload } from "@auth/jwt.ts";
import {
 bumpSessionEpoch,
 createUser,
 updatePasswordHash,
 type MedplumProvision,
 type PublicUser,
 type User,
} from "@module/user/helper.ts";
import { createStaff } from "@module/clinic/helper.ts";
import type { RegisterInput } from "@module/auth/auth.service.ts";
import { and, eq, isNull } from "drizzle-orm";
import { isBefore, subDays } from "date-fns";
import { createHash, randomBytes } from "node:crypto";

const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const RESET_TTL_MS = 60 * 60 * 1000;
const IDLE_WINDOW_DAYS = 3;

export interface AuthResult {
 user: PublicUser;
 token: string;
 refreshToken: string;
}

export function requireUserId(req: { user: JwtPayload }): string {
 return req.user.userId;
}

interface IssuedRefreshToken {
 token: string;
 expiresAt: Date;
}

function generateToken(): string {
 return randomBytes(32).toString("base64url");
}

function hashToken(raw: string): string {
 return createHash("sha256").update(raw).digest("hex");
}

export async function issueSession(
 user: PublicUser | User,
 db: DbClient = defaultDb,
): Promise<Result<AuthResult>> {
 const token = await signJwt({
  userId: user.id,
  accountType: user.accountType,
  email: user.email,
  sessionEpoch: user.sessionEpoch,
 });
 const [issued, err] = await issueRefreshToken(user.id, db);
 if (err || !issued) return [null, err];
 const { passwordHash: _passwordHash, ...publicUser } = user as User;
 return [{ user: publicUser, token, refreshToken: issued.token }, null];
}

async function issueRefreshToken(
 userId: string,
 db: DbClient = defaultDb,
): Promise<Result<IssuedRefreshToken>> {
 try {
  const token = generateToken();
  const expiresAt = new Date(Date.now() + REFRESH_TTL_MS);
  await db.insert(refreshTokens).values({
   userId,
   tokenHash: hashToken(token),
   revoked: false,
   expiresAt,
  });
  return [{ token, expiresAt }, null];
 } catch (e) {
  return [null, asError(e)];
 }
}

export interface VerifiedRefreshToken {
 userId: string;
 createdAt: Date;
}

export async function verifyRefreshToken(
 raw: string,
): Promise<Result<VerifiedRefreshToken>> {
 try {
  const [row] = await defaultDb
   .select()
   .from(refreshTokens)
   .where(
    and(
     eq(refreshTokens.tokenHash, hashToken(raw)),
     eq(refreshTokens.revoked, false),
    ),
   )
   .limit(1);
  if (!row) return [null, APIError.unauthorized("Invalid refresh token")];
  if (row.expiresAt.getTime() < Date.now()) {
   return [null, APIError.unauthorized("Refresh token expired")];
  }
  return [{ userId: row.userId, createdAt: row.createdAt }, null];
 } catch (e) {
  return [null, asError(e)];
 }
}

export function isIdle(lastActivity: Date): boolean {
 return isBefore(lastActivity, subDays(new Date(), IDLE_WINDOW_DAYS));
}

export async function revokeUserRefreshTokens(
 userId: string,
 db: DbClient = defaultDb,
): Promise<Result<void>> {
 try {
  await db
   .update(refreshTokens)
   .set({ revoked: true, revokedAt: new Date() })
   .where(
    and(eq(refreshTokens.userId, userId), eq(refreshTokens.revoked, false)),
   );
  return [undefined, null];
 } catch (e) {
  return [null, asError(e)];
 }
}

export async function issuePasswordResetToken(
 userId: string,
): Promise<Result<string>> {
 try {
  const token = generateToken();
  const expiresAt = new Date(Date.now() + RESET_TTL_MS);
  await defaultDb
   .insert(passwordResetTokens)
   .values({ userId, tokenHash: hashToken(token), expiresAt });
  return [token, null];
 } catch (e) {
  return [null, asError(e)];
 }
}

export async function consumePasswordResetToken(
 raw: string,
 db: DbClient = defaultDb,
): Promise<Result<string>> {
 try {
  const [row] = await db
   .select()
   .from(passwordResetTokens)
   .where(
    and(
     eq(passwordResetTokens.tokenHash, hashToken(raw)),
     isNull(passwordResetTokens.usedAt),
    ),
   )
   .limit(1);
  if (!row)
   return [null, APIError.badRequest("Invalid or expired reset token")];
  if (row.expiresAt.getTime() < Date.now()) {
   return [null, APIError.badRequest("Invalid or expired reset token")];
  }
  await db
   .update(passwordResetTokens)
   .set({ usedAt: new Date() })
   .where(eq(passwordResetTokens.id, row.id));
  return [row.userId, null];
 } catch (e) {
  return [null, asError(e)];
 }
}

export async function createRegisteredUser(
 input: RegisterInput,
 link: MedplumProvision,
 passwordHash: string,
 db: DbClient = defaultDb,
): Promise<AuthResult> {
 const [user, err] = await createUser(
  {
   email: input.email,
   passwordHash,
   accountType: input.accountType,
   firstName: input.firstName,
   lastName: input.lastName,
   medplum: link,
  },
  db,
 );
 if (err || !user) {
  throw err ?? APIError.internalServer("Failed to create user");
 }

 if (input.accountType === "patient") {
  const profileErr = await db
   .insert(patientProfiles)
   .values({
    userId: user.id,
    fullName: `${input.firstName} ${input.lastName}`,
    dateOfBirth: input.birthDate ? input.birthDate.split("T")[0] : undefined,
    sex: input.gender,
    medplumPatientId: link.patientId,
    medplumMembershipId: link.membershipId,
   })
   .onConflictDoNothing();
  if (profileErr) {
   throw profileErr;
  }
 }

 if (input.accountType === "staff") {
  const [, staffErr] = await createStaff(user.id, {
   staffRole: input.staffRole,
   medplumPractitionerId: link.practitionerId,
   medplumMembershipId: link.membershipId,
   status: "pending",
  });
  if (staffErr) {
   throw staffErr;
  }
 }

 const [issued, authErr] = await issueSession(user, db);
 if (authErr || !issued) {
  throw authErr ?? APIError.internalServer("Failed to issue session");
 }
 return issued;
}

export async function rotateSession(user: PublicUser): Promise<AuthResult> {
 const [, rerr] = await revokeUserRefreshTokens(user.id);
 if (rerr) throw rerr;
 const [session, ierr] = await issueSession(user);
 if (ierr || !session) {
  throw ierr ?? APIError.internalServer("Failed to issue session");
 }
 return session;
}

export async function persistPasswordChange(
 userId: string,
 hash: string,
): Promise<void> {
 const [, uerr] = await updatePasswordHash(userId, hash);
 if (uerr) throw uerr;
 await invalidateAllSessions(userId);
}

export async function persistPasswordReset(
 token: string,
 hash: string,
): Promise<void> {
 const [userId, err] = await consumePasswordResetToken(token);
 if (err || !userId) {
  throw err ?? APIError.badRequest("Invalid or expired reset token");
 }
 const [, uerr] = await updatePasswordHash(userId, hash);
 if (uerr) throw uerr;
 await invalidateAllSessions(userId);
}

export async function revokeSession(userId: string): Promise<void> {
  await invalidateAllSessions(userId);
}

export async function invalidateAllSessions(userId: string): Promise<void> {
  const [, rerr] = await revokeUserRefreshTokens(userId);
  if (rerr) throw rerr;
  const [, eerr] = await bumpSessionEpoch(userId);
  if (eerr) throw eerr;
}

export async function createUserForStaff(input: {
  email: string;
  firstName: string;
  lastName: string;
}): Promise<void> {
  const { db } = await import("@db/db.ts");
  const { users } = await import("@db/schema/user.ts");
  const { hashPassword } = await import("@shared/util/password.ts");
  const { randomBytes } = await import("node:crypto");

  const passwordHash = await hashPassword(randomBytes(32).toString("base64url"));
  if (!passwordHash[0]) throw passwordHash[1];

  await db.insert(users).values({
    email: input.email.toLowerCase(),
    passwordHash: passwordHash[0],
    accountType: "staff",
    firstName: input.firstName,
    lastName: input.lastName,
  });
}
