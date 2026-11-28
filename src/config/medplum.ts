/** @format */

import { ClientStorage, MedplumClient } from "@medplum/core";
import type { Meta } from "@medplum/fhirtypes";
import { Medplum } from "@/env.ts";

const ON_BEHALF_OF_HEADER = "X-Medplum-On-Behalf-Of";

function createMemoryStorage(): Storage {
 const data = new Map<string, string>();
 return {
  get length() {
   return data.size;
  },
  clear: () => data.clear(),
  getItem: (key: string) => data.get(key) ?? null,
  key: (index: number) => [...data.keys()][index] ?? null,
  removeItem: (key: string) => {
   data.delete(key);
  },
  setItem: (key: string, value: string) => {
   data.set(key, value);
  },
 } as unknown as Storage;
}

const storage = new ClientStorage(createMemoryStorage());

export const medplum = new MedplumClient({
 baseUrl: Medplum.baseUrl,
 clientId: Medplum.clientId,
 clientSecret: Medplum.clientSecret,
 storage,
 resourceCacheSize: 0,
});

export interface MedplumContext {
 client: MedplumClient;
 organizationId?: string;
 organizationReference?: string;
 withTenant<T extends object>(resource: T): T & { meta?: Meta };
}

function requestClient(onBehalfOf?: string): MedplumClient {
 if (!onBehalfOf) return medplum;

 const client = new MedplumClient({
  baseUrl: Medplum.baseUrl,
  clientId: Medplum.clientId,
  clientSecret: Medplum.clientSecret,
  storage,
  resourceCacheSize: 0,
  fetch: (url, options = {}) => {
   if (url.includes("/oauth2/token")) return fetch(url, options);
   const headers = new Headers(options.headers);
   headers.set(ON_BEHALF_OF_HEADER, onBehalfOf);
   return fetch(url, { ...options, headers });
  },
 });

 const login = medplum.getActiveLogin();
 if (login?.accessToken) {
  client.setAccessToken(login.accessToken, login.refreshToken);
 }
 return client;
}

export function createMedplumContext(options: {
 organizationId?: string;
 onBehalfOf?: string;
} = {}): MedplumContext {
 const organizationReference = options.organizationId
  ? `Organization/${options.organizationId}`
  : undefined;
 return {
  client: requestClient(options.onBehalfOf),
  organizationId: options.organizationId,
  organizationReference,
  withTenant: (resource) => withTenantAccount(resource, organizationReference),
 };
}

export function withTenantAccount<T extends object>(
 resource: T,
 reference: string | undefined,
): T & { meta?: Meta } {
 const typed = resource as T & { meta?: Meta };
 if (!reference) return typed;
 const accounts = typed.meta?.accounts ?? [];
 if (accounts.some((account) => account.reference === reference)) {
  return typed;
 }
 return {
  ...typed,
  meta: {
   ...typed.meta,
   accounts: [...accounts, { reference }],
  },
 };
}

export async function connectMedplum(): Promise<void> {
 if (!Medplum.clientSecret) return;
 await medplum.startClientLogin(Medplum.clientId, Medplum.clientSecret);
}
