/** @format */

import { OperationOutcomeError } from "@medplum/core";
import type { OperationOutcome } from "@medplum/fhirtypes";
import HttpStatus, { type HttpStatusCodeType } from "@enum/http.ts";

const ISSUE_STATUS: Record<string, HttpStatusCodeType> = {
 "not-found": HttpStatus.NOT_FOUND,
 forbidden: HttpStatus.FORBIDDEN,
 login: HttpStatus.UNAUTHORIZED,
 security: HttpStatus.UNAUTHORIZED,
 conflict: HttpStatus.CONFLICT,
 duplicate: HttpStatus.CONFLICT,
 throttled: HttpStatus.TOO_MANY_REQUESTS,
 invalid: HttpStatus.BAD_REQUEST,
 required: HttpStatus.BAD_REQUEST,
 structure: HttpStatus.BAD_REQUEST,
 value: HttpStatus.BAD_REQUEST,
 "business-rule": HttpStatus.UNPROCESSABLE_ENTITY,
};

export function isMedplumError(value: unknown): value is OperationOutcomeError {
 return value instanceof OperationOutcomeError;
}

export function medplumErrorOutcome(
 error: OperationOutcomeError,
): OperationOutcome {
 return error.outcome;
}

export function medplumErrorStatus(
 error: OperationOutcomeError,
): HttpStatusCodeType {
 const code = error.outcome?.issue?.[0]?.code;
 return (
  (code ? ISSUE_STATUS[code] : undefined) ?? HttpStatus.BAD_GATEWAY
 );
}

export function medplumErrorMessage(error: OperationOutcomeError): string {
 const issue = error.outcome?.issue?.[0];
 return (
  issue?.diagnostics ??
  issue?.details?.text ??
  error.message ??
  "Upstream Medplum request failed"
 );
}
