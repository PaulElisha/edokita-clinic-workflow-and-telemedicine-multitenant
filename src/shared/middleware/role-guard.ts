/** @format */
import { type AccountType, type StaffRole } from "@db/schema/role.ts";
import * as APIError from "@error/APIError.ts";
import type { NextFunction, Request, Response } from "express";
import type { AuthUser } from "@module/user/helper.ts";

const STAFF_ROLE_VALUES = [
  "doctor",
  "nurse",
  "receptionist",
  "lab_admin",
  "pharmacist",
  "clinic_manager",
  "admin",
  "lab",
] as const;

const ACCOUNT_TYPE_VALUES = ["patient", "staff"] as const;

const roleGuard =
  (...allowed: (AccountType | StaffRole)[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(APIError.unauthorized());
    const user = req.user as AuthUser;

    const allowedAccountTypes = allowed.filter((a): a is AccountType =>
      ACCOUNT_TYPE_VALUES.includes(a as AccountType),
    );
    const allowedStaffRoles = allowed.filter((a): a is StaffRole =>
      STAFF_ROLE_VALUES.includes(a as StaffRole),
    );

    const accountTypeOk =
      allowedAccountTypes.length === 0 ||
      allowedAccountTypes.includes(user.accountType);
    const staffRoleOk =
      allowedStaffRoles.length === 0 ||
      (user.activeStaff &&
        allowedStaffRoles.includes(user.activeStaff.staffRole as StaffRole));

    if (!accountTypeOk && !staffRoleOk) {
      return next(APIError.forbidden("Insufficient permissions"));
    }
    next();
  };

const staffRoleGuard =
  (...allowedRoles: StaffRole[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(APIError.unauthorized());
    const user = req.user as AuthUser;
    const activeStaff = user.activeStaff;
    if (!activeStaff || !allowedRoles.includes(activeStaff.staffRole as StaffRole)) {
      return next(APIError.forbidden("Insufficient staff role permissions"));
    }
    next();
  };

export { roleGuard, staffRoleGuard };
export default roleGuard;