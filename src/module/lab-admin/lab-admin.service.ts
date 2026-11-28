/** @format */

import type { MedplumContext } from "@medplum";

import * as APIError from "@shared/error/APIError.ts";
import {
  buildServiceRequestResource,
  buildDiagnosticReportResource,
  buildSpecimenResource,
  fetchLabOrders,
  fetchDiagnosticReports,
} from "@module/lab-admin/helper.ts";
import type { FhirServiceRequest, FhirDiagnosticReport, FhirSpecimen } from "@shared/types/fhir.ts";
import type { ListResult, Result } from "@shared/types.ts";
import asError from "@shared/error/as-error.ts";
import { z } from "zod";

export const labOrderBodySchema = z.object({
  patientId: z.string().min(1),
  practitionerId: z.string().optional(),
  serviceType: z.string().optional(),
  category: z.string().optional(),
  code: z.string().min(1),
  reasonCode: z.string().optional(),
  occurrenceDateTime: z.string().optional(),
  priority: z.enum(["routine", "urgent", "asap", "stat"]).optional(),
  bodySite: z.string().optional(),
  specimenRequirement: z.string().optional(),
  status: z
    .enum([
      "draft",
      "active",
      "on-hold",
      "revoked",
      "completed",
      "entered-in-error",
      "unknown",
    ])
    .optional(),
  note: z.string().optional(),
});
export type CreateLabOrderInput = z.infer<typeof labOrderBodySchema>;

export const diagnosticReportBodySchema = z.object({
  patientId: z.string().min(1),
  practitionerId: z.string().optional(),
  serviceRequestId: z.string().optional(),
  category: z.string().optional(),
  code: z.string().min(1),
  status: z
    .enum([
      "registered",
      "partial",
      "preliminary",
      "final",
      "amended",
      "corrected",
      "appended",
      "cancelled",
      "entered-in-error",
      "unknown",
    ])
    .optional(),
  effectiveDateTime: z.string().optional(),
  issued: z.string().optional(),
  conclusion: z.string().optional(),
  conclusionCode: z.array(z.string()).optional(),
  presentedForm: z.array(z.object({
    contentType: z.string(),
    data: z.string(),
    title: z.string().optional(),
  })).optional(),
});
export type CreateDiagnosticReportInput = z.infer<typeof diagnosticReportBodySchema>;

export const specimenBodySchema = z.object({
  patientId: z.string().min(1),
  requestId: z.string().optional(),
  type: z.string().optional(),
  collection: z.object({
    collectorId: z.string().optional(),
    collectedDateTime: z.string().optional(),
    quantity: z.number().optional(),
    method: z.string().optional(),
    bodySite: z.string().optional(),
  }).optional(),
  status: z
    .enum([
      "available",
      "unavailable",
      "unsatisfactory",
      "entered-in-error",
    ])
    .optional(),
  note: z.string().optional(),
});
export type CreateSpecimenInput = z.infer<typeof specimenBodySchema>;

export const labAdminListQuerySchema = z.object({
  _count: z.coerce.number().int().positive().max(100).optional(),
  patientId: z.string().optional(),
  practitionerId: z.string().optional(),
  status: z.string().optional(),
  category: z.string().optional(),
  code: z.string().optional(),
});
export type LabAdminListQuery = z.infer<typeof labAdminListQuerySchema>;

type ServiceRequestListResult = ListResult<FhirServiceRequest>;
type DiagnosticReportListResult = ListResult<FhirDiagnosticReport>;
type SpecimenListResult = ListResult<FhirSpecimen>;

export class LabAdminService {
  static listLabOrders = async (
    query: LabAdminListQuery,
    ctx: MedplumContext,
  ): Promise<Result<ServiceRequestListResult>> => {
    try {
      const params: Record<string, string | number | boolean | undefined> = {
        _count: query._count,
      };
      if (query.patientId) params.patient = query.patientId;
      if (query.practitionerId) params.requester = query.practitionerId;
      if (query.status) params.status = query.status;
      if (query.category) params.category = query.category;
      if (query.code) params.code = query.code;

      const orders = await ctx.client.searchResources("ServiceRequest", params);
      return [
        { total: orders.bundle.total ?? orders.length, items: orders },
        null,
      ];
    } catch (e) {
      return [null, asError(e)];
    }
  };

  static getLabOrder = async (
    id: string,
    ctx: MedplumContext,
  ): Promise<Result<FhirServiceRequest>> => {
    try {
      const order = await ctx.client.readResource("ServiceRequest", id);
      return [order, null];
    } catch (e) {
      return [null, asError(e)];
    }
  };

  static createLabOrder = async (
    input: CreateLabOrderInput,
    ctx: MedplumContext,
  ): Promise<Result<FhirServiceRequest>> => {
    try {
      const created = await ctx.client.createResource<FhirServiceRequest>(
        buildServiceRequestResource(input) as unknown as FhirServiceRequest,
      );
      if (!created.id) {
        return [
          null,
          APIError.medplum("Medplum did not return a service request id"),
        ];
      }
      return [created, null];
    } catch (e) {
      return [null, asError(e)];
    }
  };

  static listDiagnosticReports = async (
    query: LabAdminListQuery,
    ctx: MedplumContext,
  ): Promise<Result<DiagnosticReportListResult>> => {
    try {
      const params: Record<string, string | number | boolean | undefined> = {
        _count: query._count,
      };
      if (query.patientId) params.patient = query.patientId;
      if (query.practitionerId) params.performer = query.practitionerId;
      if (query.status) params.status = query.status;
      if (query.code) params.code = query.code;

      const reports = await ctx.client.searchResources("DiagnosticReport", params);
      return [
        { total: reports.bundle.total ?? reports.length, items: reports },
        null,
      ];
    } catch (e) {
      return [null, asError(e)];
    }
  };

  static getDiagnosticReport = async (
    id: string,
    ctx: MedplumContext,
  ): Promise<Result<FhirDiagnosticReport>> => {
    try {
      const report = await ctx.client.readResource("DiagnosticReport", id);
      return [report, null];
    } catch (e) {
      return [null, asError(e)];
    }
  };

  static createDiagnosticReport = async (
    input: CreateDiagnosticReportInput,
    ctx: MedplumContext,
  ): Promise<Result<FhirDiagnosticReport>> => {
    try {
      const created = await ctx.client.createResource<FhirDiagnosticReport>(
        ctx.withTenant(buildDiagnosticReportResource(input) as unknown as FhirDiagnosticReport),
      );
      if (!created.id) {
        return [
          null,
          APIError.medplum("Medplum did not return a diagnostic report id"),
        ];
      }
      return [created, null];
    } catch (e) {
      return [null, asError(e)];
    }
  };

  static listSpecimens = async (
    query: LabAdminListQuery,
    ctx: MedplumContext,
  ): Promise<Result<SpecimenListResult>> => {
    try {
      const params: Record<string, string | number | boolean | undefined> = {
        _count: query._count,
      };
      if (query.patientId) params.subject = query.patientId;
      if (query.status) params.status = query.status;

      const specimens = await ctx.client.searchResources("Specimen", params);
      return [
        { total: specimens.bundle.total ?? specimens.length, items: specimens },
        null,
      ];
    } catch (e) {
      return [null, asError(e)];
    }
  };

  static getSpecimen = async (
    id: string,
    ctx: MedplumContext,
  ): Promise<Result<FhirSpecimen>> => {
    try {
      const specimen = await ctx.client.readResource("Specimen", id);
      return [specimen, null];
    } catch (e) {
      return [null, asError(e)];
    }
  };

  static createSpecimen = async (
    input: CreateSpecimenInput,
    ctx: MedplumContext,
  ): Promise<Result<FhirSpecimen>> => {
    try {
      const created = await ctx.client.createResource<FhirSpecimen>(
        buildSpecimenResource(input) as unknown as FhirSpecimen,
      );
      if (!created.id) {
        return [
          null,
          APIError.medplum("Medplum did not return a specimen id"),
        ];
      }
      return [created, null];
    } catch (e) {
      return [null, asError(e)];
    }
  };

  static getPatientLabOrders = async (
    patientId: string,
    ctx: MedplumContext,
  ): Promise<Result<FhirServiceRequest[]>> => {
    try {
      const orders = await fetchLabOrders(patientId, ctx);
      return [orders, null];
    } catch (e) {
      return [null, asError(e, "getPatientLabOrders")];
    }
  };

  static getPatientDiagnosticReports = async (
    patientId: string,
    ctx: MedplumContext,
  ): Promise<Result<FhirDiagnosticReport[]>> => {
    try {
      const reports = await fetchDiagnosticReports(patientId, ctx);
      return [reports, null];
    } catch (e) {
      return [null, asError(e, "getPatientDiagnosticReports")];
    }
  };
}