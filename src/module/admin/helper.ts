/** @format */

import type { MedplumContext } from "@medplum";
import type { ResourceType } from "@medplum/fhirtypes";

import type { Result } from "@shared/types.ts";
import asError from "@shared/error/as-error.ts";

export async function countResources(
 ctx: MedplumContext,
 resourceType: string,
 params: Record<string, string | number> = {},
): Promise<Result<number>> {
 try {
  const resources = await ctx.client.searchResources(
   resourceType as ResourceType,
   {
    ...params,
    _count: 1,
   },
  );
  return [resources.bundle.total ?? resources.length, null];
 } catch (e) {
  return [null, asError(e)];
 }
}
