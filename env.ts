/** @format */
import { env as loadEnv } from "custom-env";
import z from "zod";

process.env.APP_STAGE = process.env.APP_STAGE || "dev";

const isProduction = process.env.APP_STAGE === "prod";
const isDevelopment = process.env.APP_STAGE === "dev";
const isTesting = process.env.APP_STAGE === "test";

if (isProduction) {
 loadEnv("prod");
} else if (isTesting) {
 loadEnv("test");
} else if (isDevelopment) {
 loadEnv("dev");
}

process.env.NODE_ENV =
 process.env.NODE_ENV ||
 (isProduction ? "production" : isTesting ? "testing" : "development");

const EnvSchema = z.object({
  VERSION: z.string(),

  PORT: z.coerce.number(),
  LOCAL_URL: z.string(),

  NODE_ENV: z.enum(["production", "development", "testing"]),
  APP_STAGE: z.enum(["dev", "test", "prod"]).default("dev"),

  CORS_ORIGIN: z.string(),
  LOG_LEVEL: z.string().default("info"),

  MEDPLUM_BASE_URL: z.string().default("https://api.medplum.com"),
  MEDPLUM_CLIENT_ID: z.string(),
  MEDPLUM_CLIENT_SECRET: z.string().default(""),
  MEDPLUM_PROJECT_ID: z.string().default("default"),
  MEDPLUM_PATIENT_ACCESS_POLICY_ID: z.string().optional(),
  MEDPLUM_BASE_PRACTITIONER_ACCESS_POLICY_ID: z.string().optional(),
  MEDPLUM_DOCTOR_ACCESS_POLICY_ID: z.string().optional(),
  MEDPLUM_NURSE_ACCESS_POLICY_ID: z.string().optional(),
  MEDPLUM_RECEPTIONIST_ACCESS_POLICY_ID: z.string().optional(),
  MEDPLUM_LAB_ADMIN_ACCESS_POLICY_ID: z.string().optional(),
  MEDPLUM_PHARMACIST_ACCESS_POLICY_ID: z.string().optional(),
  MEDPLUM_CLINIC_MANAGER_ACCESS_POLICY_ID: z.string().optional(),
  MEDPLUM_DEFAULT_SITE: z.string().default("default"),
  MEDPLUM_DEFAULT_APPOINTMENT_CATEGORY: z.string().default("5"),
  MEDPLUM_DEFAULT_FACILITY: z.string().default(""),
  MEDPLUM_DEFAULT_BILLING_LOCATION: z.string().default(""),
  MEDPLUM_WORKING_HOURS_START: z.string().default("09:00"),
  MEDPLUM_WORKING_HOURS_END: z.string().default("17:00"),

  FRONTEND_URL: z.string().default("http://localhost:3000"),
  EMR_ACCESS_TTL_HOURS: z.coerce.number().int().positive().default(24),

  DATABASE_URL: z
    .string()
    .default("postgres://postgres:postgres@localhost:5432/edokita"),

  APP_JWT_PRIVATE_KEY: z.string().optional(),
  APP_JWT_PUBLIC_KEY: z.string().optional(),

  TOKEN_ENCRYPTION_KEY: z.string().optional(),
});
type EnvType = z.infer<typeof EnvSchema>;
let Env: EnvType;

try {
 const parsed = EnvSchema.safeParse(process.env);

 if (!parsed.success) {
  console.error("Invalid environment variables:");
  parsed.error.issues.forEach((e) => {
   const path = e.path.join(".");
   console.error(`${path}-${e.message}`);
  });
  process.exit(1);
 }

 Env = parsed.data;
} catch (e) {
 if (e instanceof z.ZodError) {
  console.error("Invalid environment variables:", e.issues);
  console.log(JSON.stringify(z.treeifyError(e), null, 2));

  e.issues.forEach((err) => {
   const path = err.path.join(".");
   console.log(`${path}-${err.message}`);
  });

  process.exit(1);
 }

 throw e;
}

const withoutTrailingSlash = (value: string) => value.replace(/\/+$/, "");
const medplumUrl = withoutTrailingSlash(Env.MEDPLUM_BASE_URL);

const Medplum = {
  url: medplumUrl,
  baseUrl: medplumUrl,
  apiBase: `${medplumUrl}/fhir/R4`,
  fhirBase: `${medplumUrl}/fhir/R4`,
  oauthUrl: `${medplumUrl}/oauth2/token`,
  projectId: Env.MEDPLUM_PROJECT_ID,
  patientAccessPolicyId: Env.MEDPLUM_PATIENT_ACCESS_POLICY_ID,
  basePractitionerAccessPolicyId:
    Env.MEDPLUM_BASE_PRACTITIONER_ACCESS_POLICY_ID,
  doctorAccessPolicyId: Env.MEDPLUM_DOCTOR_ACCESS_POLICY_ID,
  nurseAccessPolicyId: Env.MEDPLUM_NURSE_ACCESS_POLICY_ID,
  receptionistAccessPolicyId: Env.MEDPLUM_RECEPTIONIST_ACCESS_POLICY_ID,
  labAdminAccessPolicyId: Env.MEDPLUM_LAB_ADMIN_ACCESS_POLICY_ID,
  pharmacistAccessPolicyId: Env.MEDPLUM_PHARMACIST_ACCESS_POLICY_ID,
  clinicManagerAccessPolicyId: Env.MEDPLUM_CLINIC_MANAGER_ACCESS_POLICY_ID,
  defaultSite: Env.MEDPLUM_DEFAULT_SITE,
  clientId: Env.MEDPLUM_CLIENT_ID,
  clientSecret: Env.MEDPLUM_CLIENT_SECRET,
  defaultAppointmentCategory: Env.MEDPLUM_DEFAULT_APPOINTMENT_CATEGORY,
  defaultFacility: Env.MEDPLUM_DEFAULT_FACILITY,
  defaultBillingLocation: Env.MEDPLUM_DEFAULT_BILLING_LOCATION,
  workingHoursStart: Env.MEDPLUM_WORKING_HOURS_START,
  workingHoursEnd: Env.MEDPLUM_WORKING_HOURS_END,
};

if (!Env.MEDPLUM_CLIENT_SECRET) {
 console.warn(
  "MEDPLUM_CLIENT_SECRET is not set; Medplum client-credentials requests will fail until it is configured.",
 );
}

export const isProd = () => Env.APP_STAGE === "prod";

export { Env, Medplum };
export default Env;
