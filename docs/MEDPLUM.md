# Medplum Integration Guide

This repository uses **Medplum** as the clinical system of record. The API keeps its
own PostgreSQL database for application identity, sessions, messaging, appointment
overlays, access grants, and notification state. Clinical resources live in Medplum
and are accessed over FHIR R4 and Medplum's OAuth2 client-credentials flow.

---

## 1. Architecture

```text
Browser / mobile app
        |
        | app JWT
        v
E-Dokita API  --------------------  PostgreSQL
        |
        | OAuth2 client_credentials
        | + X-Medplum-On-Behalf-Of
        v
Medplum FHIR R4 API
```

The API uses one backend OAuth2 client, configured once in
`src/config/medplum.ts`. It does **not** store Medplum user tokens. The
client-credentials token is cached in process memory using `ClientStorage` (Node
has no usable `localStorage`). Each request selects a Medplum profile with the
`X-Medplum-On-Behalf-Of` header:

- staff: `Practitioner/{id}`
- patients: `Patient/{id}`
- system/background work: no header, so writes are attributed to the backend client

Medplum's access policies decide what the client and delegated profile may do. The
OAuth2 client must be a **Project Administrator** for On-Behalf-Of to work.

---

## 2. Medplum configuration

Create a Medplum project and a client application with client-credentials support.
The backend also needs a `Patient` and `Practitioner` for every app user that should
be attributed. Registration creates these profiles.

Required environment variables:

```bash
MEDPLUM_BASE_URL=https://api.medplum.com
MEDPLUM_CLIENT_ID=your-client-id
MEDPLUM_CLIENT_SECRET=your-client-secret
MEDPLUM_PROJECT_ID=your-project-id
MEDPLUM_DEFAULT_SITE=default
```

Access policies are configured separately:

```bash
MEDPLUM_PATIENT_ACCESS_POLICY_ID=
MEDPLUM_PRACTITIONER_ACCESS_POLICY_ID=
MEDPLUM_BASE_PRACTITIONER_ACCESS_POLICY_ID=
```

`MEDPLUM_BASE_PRACTITIONER_ACCESS_POLICY_ID` is required for staff who register
before joining a clinic. It must not grant access to patient or clinic data.

Optional scheduling defaults:

```bash
MEDPLUM_DEFAULT_APPOINTMENT_CATEGORY=5
MEDPLUM_DEFAULT_FACILITY=
MEDPLUM_DEFAULT_BILLING_LOCATION=
MEDPLUM_WORKING_HOURS_START=09:00
MEDPLUM_WORKING_HOURS_END=17:00
```

The exact access policy is environment-specific. At minimum, the application needs
read/write access to the resources used by the routes below:

- `Patient`, `Practitioner`, `Organization`
- `Appointment`, `Encounter`, `Observation`
- `Condition`, `AllergyIntolerance`, `MedicationRequest`
- `ServiceRequest`, `DiagnosticReport`, `DocumentReference`

---

## 3. Authentication and attribution

1. The browser authenticates to this API and receives an app JWT.
2. `authenticate` loads the app user and their linked Medplum profile IDs.
3. `withMedplum` resolves the clinic organization and attaches `req.medplum`,
   a request-scoped `MedplumContext`. On-Behalf-Of is:
   - `patient` role: `Patient/{patientId}`
   - staff/admin with `practitionerId`: `Practitioner/{practitionerId}`
   - admin without a practitioner: service account (no On-Behalf-Of)
4. The request client shares the cached client-credentials token storage and its
   fetch wrapper adds the On-Behalf-Of header. Without On-Behalf-Of it uses the
   global service-account client.

Request-scoped services receive the context explicitly:

```ts
import type { MedplumContext } from "@medplum";

async function createPatient(ctx: MedplumContext) {
 const patient = await ctx.client.createResource(
  ctx.withTenant({
   resourceType: "Patient",
   name: [{ family: "Doe" }],
  }),
 );
 return patient;
}
```

There is no Medplum `AsyncLocalStorage`. Provisioning, tenant lookup, directory
lookup, and system endpoints use the global `medplum` service-account client
directly. There is no per-user Medplum token table, refresh token, or browser
redirect. `/api/medplum/ping` checks the Medplum connection.

---

## 4. Provisioning

`src/module/medplum/provision.service.ts` provisions users during registration
through the Medplum invite API (`MedplumClient.invite`):

- doctors, lab users, and admins: `Practitioner`
- patients: `Patient`

Each invite creates a `User`, the FHIR profile, and a `ProjectMembership` with
`sendEmail: false` and `upsert: true`. The membership is required for
On-Behalf-Of delegation, even though users never receive a Medplum login.

Doctor registration is identity-only. The doctor is created with the base
practitioner policy and no `%organization` parameter; `app_users.clinic_id`
remains `NULL`. They can sign in, but the base policy grants no patient or clinic
data access. Lab/admin registration can still attach a clinic when `clinicId` is
provided; without one they also use the base policy.

Clinic affiliation is a separate clinic-admin action:

```http
POST /api/clinics/lagos-main/staff/invite
Content-Type: application/json

{ "email": "doctor@example.com", "departmentId": "optional-healthcare-service-id" }
```

Affiliation updates the existing `ProjectMembership` to the clinic-scoped
practitioner policy with the `%organization` parameter, creates a
`PractitionerRole` for the clinic/department, and sets `app_users.clinic_id` and
`app_users.medplum_practitioner_role_id`. A user already affiliated with a
different clinic receives a conflict.

Practitioners are matched by the email identifier system
`urn:e-dokita:email` before creation, so retries do not create duplicates. NPI is
stored under `http://hl7.org/fhir/sid/us-npi`.

Profile and affiliation IDs are stored in `app_users.medplum_patient_id`,
`app_users.medplum_practitioner_id`, `app_users.medplum_membership_id`, and
`app_users.medplum_practitioner_role_id`.

---

## 5. FHIR resources

All clinical services use the Medplum FHIR R4 API directly through `@medplum/core`.
Routes map to resources as follows:

| Route | Medplum resource |
| --- | --- |
| `/api/medplum/users` | `Practitioner` |
| `/api/medplum/facilities` | `Organization` |
| `/api/appointments` | `Appointment` |
| `/api/emr/patients/{id}/encounters` | `Encounter` |
| `/api/emr/patients/{id}/encounters/{id}/vitals` | `Observation` (vital-signs) |
| `/api/emr/patients/{id}/encounters/{id}/soap-notes` | `DocumentReference` |
| `/api/emr/patients/{id}/conditions` | `Condition` |
| `/api/emr/patients/{id}/allergies` | `AllergyIntolerance` |
| `/api/emr/patients/{id}/medications` | `MedicationRequest` |
| `/api/emr/patients/{id}/observations` | `Observation` |
| `/api/prescriptions` | `MedicationRequest` |
| `/api/lab/orders` | `ServiceRequest` |
| `/api/lab/results` | `DiagnosticReport` + `Observation` |

Implementation notes:

- SOAP notes are stored as JSON in a `DocumentReference` attachment.
- Lab orders are `ServiceRequest` resources with the SNOMED laboratory category.
- Lab results create one `Observation` per result item and link them from a
  `DiagnosticReport` via `result`; the report links back to the order via
  `basedOn` and always includes the `LAB` report category. When a specimen
  number is supplied, a `Specimen` resource is created and referenced from the
  report and observations.
- Publishing a lab result also creates a review `Task` assigned to the ordering
  practitioner. `POST /api/lab/results/:resultId/review` marks that task
  completed; admins may complete any task for the report.
- Vitals are stored as one `Observation` with a `vital-signs` category and LOINC
  components in SI units.
- Prescription and medication history records are `MedicationRequest` resources.
- Medplum search behavior and access policies must be validated in a real project
  before production use.

---

## 6. Tenancy and access policies

Clinics are Medplum `Organization` resources. The `clinics` table maps the
application's local clinic ID to the Medplum Organization:

- `clinics.external_id`: the `users.clinicId` value used by the app
- `clinics.medplum_organization_id`: the Medplum `Organization/{id}`

Resolution order for a clinic ID:

1. `clinics.medplum_organization_id`
2. `Organization?identifier=urn:e-dokita:clinic|{clinicId}`
3. direct `Organization/{clinicId}` lookup when the value is a valid FHIR id

Admins can manage mappings with `GET /api/admin/clinics` and
`POST /api/admin/clinics`:

```json
{ "clinicId": "lagos-main", "name": "Lagos Main", "medplumOrganizationId": "optional-org-id" }
```

When `medplumOrganizationId` is omitted, the service looks up an Organization by
the clinic identifier and creates one if none exists.

The resolved Organization is stored in the request context. New clinical
resources are tagged with `meta.accounts = [Organization/{id}]`; patients also get
`managingOrganization`. Staff receive a `PractitionerRole` when they are
affiliated with a clinic, not during identity registration. Lab results use the ordering clinic's
Organization (from the `ServiceRequest` or patient) rather than the lab user's
Organization, so results remain visible to the ordering clinic. Lab access
policies must therefore allow reading orders and writing results for the
ordering clinic's Organization.

`meta.accounts` tagging is not the security boundary by itself. Enforce tenancy
with Medplum `AccessPolicy` resources and attach them through
`MEDPLUM_PATIENT_ACCESS_POLICY_ID`, `MEDPLUM_PRACTITIONER_ACCESS_POLICY_ID`, and
`MEDPLUM_BASE_PRACTITIONER_ACCESS_POLICY_ID`. Policies should scope reads/writes
by `Organization` compartment or `meta.accounts`, and must be validated against a
real project.

---

## 7. Database and transactions

PostgreSQL remains required. Start it with:

```bash
docker compose up -d postgres
npm run db:migrate
```

The schema history is a baseline migration plus the staff affiliation migrations.
Reset an existing development database from an older checkout before applying it.

The public user DTO exposes a `medplum` object with `patientId`, `practitionerId`,
`membershipId`, and `practitionerRoleId`; those values are Medplum profile,
membership, and clinic role IDs.

Existing transaction caveats remain: public service methods may hold a PostgreSQL
transaction open while awaiting Medplum. Review these boundaries before high-volume
production use.

---

## 8. Local development

```bash
npm install
cp .env.example .env
# fill in Medplum credentials
npm run db:migrate
npm run dev
```

Checks:

```bash
npm run typecheck
npm run build
```

---

## 9. Migration checklist

- [ ] Create a Medplum project and client-credentials application.
- [ ] Make the client a Project Administrator or grant equivalent On-Behalf-Of rights.
- [ ] Configure access policies for the resources listed above, including the unaffiliated practitioner policy.
- [ ] Create PostgreSQL and run migrations.
- [ ] Seed `clinics` mappings or Organization identifiers for each clinic.
- [ ] Set Medplum environment variables.
- [ ] Register a doctor, patient, and admin and verify profile links.
- [ ] Affiliate a registered doctor with a clinic and verify On-Behalf-Of access.
- [ ] Verify writes show the expected delegated profile in Medplum audit history.
- [ ] Test appointment, encounter, vitals, prescription, and lab flows.
- [ ] Confirm the Medplum error mapping and 401 retry behavior.
