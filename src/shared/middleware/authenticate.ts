/** @format */

import { resolveClinicOrganizationId } from "@module/medplum/tenant.ts";
import * as APIError from "@error/APIError.ts";
import AppError from "@error/app-error.ts";
import { verifyJwt } from "@auth/jwt.ts";
import { createMedplumContext } from "@medplum";
import { findUserById, getActiveStaff, type AuthUser } from "@module/user/helper.ts";
import { errors as jwtErrors } from "jose";
import type { NextFunction, Request, Response } from "express";

export const authenticate = async (
  req: Request,
  _res: Response,
  next: NextFunction,
) => {
  const header = req.headers.authorization ?? "";
  const [scheme, token] = header.split(" ");
  if (scheme?.toLowerCase() !== "bearer" || !token) {
    return next(APIError.unauthorized());
  }
  try {
    const payload = await verifyJwt(token);
    if (!payload.userId) {
      return next(APIError.unauthorized("Invalid session token"));
    }
    const [user, err] = await findUserById(payload.userId);
    if (err || !user) {
      return next(APIError.unauthorized("Invalid session token"));
    }
    if ((payload.sessionEpoch ?? 0) !== user.sessionEpoch) {
      return next(APIError.unauthorized("Session no longer valid"));
    }
    const activeStaff = await getActiveStaff(user.id);
    req.user = { ...payload, ...user, activeStaff } as AuthUser;
    return next();
  } catch (e) {
    if (e instanceof AppError) return next(e);
    if (e instanceof jwtErrors.JWTExpired) {
      return next(APIError.unauthorized("Session expired, please sign in again"));
    }
    return next(APIError.unauthorized("Invalid session token"));
  }
};

export const withMedplum = async (
  req: Request,
  _res: Response,
  next: NextFunction,
) => {
  if (!req.user) {
    return next(APIError.unauthorized());
  }
  const activeStaff = req.user.activeStaff;
  const organizationId = await resolveClinicOrganizationId(
    activeStaff?.clinicId ?? undefined,
  );
  const patientId = req.user.medplum.patientId;
  const practitionerId = activeStaff?.medplumPractitionerId;
  const onBehalfOf =
    req.user.accountType === "patient" && patientId
      ? `Patient/${patientId}`
      : practitionerId
        ? `Practitioner/${practitionerId}`
        : undefined;
  (req as Request & { medplum: ReturnType<typeof createMedplumContext> }).medplum =
    createMedplumContext({ organizationId, onBehalfOf });
  return next();
};
