/** @format */

import asyncHandler from "@shared/util/async-handler.ts";
import { medplum } from "@medplum";
import type { FhirCapabilityStatement } from "@shared/types/fhir.ts";
import type { AuthRequest } from "@shared/http.ts";
import type { Response } from "express";

class MedplumController {
 ping = asyncHandler(async (_req: AuthRequest, res: Response) => {
  const metadata = await medplum.get<FhirCapabilityStatement>("/metadata");
  res.json({
   success: true,
   data: {
    connected: true,
    baseUrl: medplum.getBaseUrl(),
    fhirVersion: metadata.fhirVersion ?? "R4",
   },
  });
 });
}

export default new MedplumController();
