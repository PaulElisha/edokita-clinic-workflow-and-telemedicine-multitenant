/** @format */
import {
 isMedplumError,
 medplumErrorMessage,
 medplumErrorOutcome,
 medplumErrorStatus,
} from "@error/medplum.ts";
import AppError from "./app-error.ts";
import ErrorCode from "@enum/error-code.ts";

export default function asError(value: unknown, context?: string): Error {
 if (isMedplumError(value)) {
  const message = medplumErrorMessage(value);
  return new AppError(
   context ? `${context}: ${message}` : message,
   medplumErrorStatus(value),
   ErrorCode.MEDPLUM_API_ERROR,
   medplumErrorOutcome(value),
   value,
  );
 }
 if (value instanceof AppError) {
  if (!context) return value;
  return new AppError(
   `${context}: ${value.message}`,
   value.statusCode,
   value.errorCode,
   value.details,
   value,
  );
 }
 const original = value instanceof Error ? value : undefined;
 const message =
  original?.message ??
  (typeof value === "string" ? value : `Unknown error (${typeof value})`);
 const error = new Error(context ? `${context}: ${message}` : message, {
  cause: value,
 });
 if (original?.stack) error.stack = original.stack;
 return error;
}
