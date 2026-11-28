# e-dokita-medplum Backend Architecture

A Medplum-native healthcare platform with multi-currency payments, two-phase registration/affiliation, and modular architecture.

---

## 🏗️ System Architecture Diagram

```mermaid
graph TB
    subgraph "Client Layer"
        Web[Web App]
        Mobile[Mobile App]
        Admin[Admin Portal]
    end

    subgraph "API Gateway"
        Router[Express Router]
        AuthMW[Auth Middleware]
        MedplumMW[Medplum Context Middleware]
        RoleGuard[Role Guard]
    end

    subgraph "Core Modules - Medplum-Integrated"
        AuthMod[Auth Module]
        MedplumClient[Medplum Client - Master Key]
        Provision[Provisioning Service]
        ClinicMod[Clinic Module]
        StaffMod[Staff/Clinic-Admin Module]
        ScheduleMod[Scheduling Module - $find / $book]
        EMRMod[EMR Module - Observation, Condition, Encounter]
        LabMod[Lab Module - ServiceRequest, DiagnosticReport]
        RxMod[Prescription Module - MedicationRequest, Task]
        CarePlanMod[Care Plan Module - EpisodeOfCare, CarePlan, Goal]
    end

    subgraph "Business Modules - PostgreSQL Only"
        PharmacyMod[Pharmacy E-Commerce]
        LabMarketMod[Lab Marketplace]
        PaymentMod[Payment/Subscription/Wallet]
        NotificationMod[Notification Service]
        ContentMod[Content Module]
        SupportMod[Support Module]
        AnalyticsMod[Analytics Module]
        QueueMod[Queue Module - WebSocket]
    end

    subgraph "Medplum FHIR Server"
        FHIR[(Medplum FHIR Store)]
        AccessPolicies[AccessPolicies - Doctor / Patient]
        Compartments[Compartments - %organization / %patient]
    end

    subgraph "PostgreSQL Database"
        PG[(PostgreSQL)]
        Users[users]
        Patients[patient_profiles]
        Staff[staff]
        Clinics[clinics]
        Appointments[appointment_bookings]
        Payments[payments, subscriptions, wallets]
        Pharmacy[pharmacy_catalog, orders]
        LabMarket[lab_tests, lab_orders, lab_results]
        Content[banners, blogs, health_tips]
        Support[support_tickets]
        Analytics[audit_logs, reports, widgets]
        CarePlan[episodes_of_care, care_plans, goals]
        Queue[token_queue]
    end

    Web --> Router
    Mobile --> Router
    Admin --> Router

    Router --> AuthMW
    AuthMW --> MedplumMW
    MedplumMW --> RoleGuard

    AuthMod --> MedplumClient
    Provision --> MedplumClient
    ClinicMod --> MedplumClient
    StaffMod --> MedplumClient
    ScheduleMod --> MedplumClient
    EMRMod --> MedplumClient
    LabMod --> MedplumClient
    RxMod --> MedplumClient
    CarePlanMod --> MedplumClient

    MedplumClient -.->|Client Credentials| FHIR
    MedplumClient -.->|X-Medplum-On-Behalf-Of| FHIR

    PharmacyMod --> PG
    LabMarketMod --> PG
    PaymentMod --> PG
    NotificationMod --> PG
    ContentMod --> PG
    SupportMod --> PG
    AnalyticsMod --> PG
    QueueMod --> PG

    AuthMod --> PG
    ClinicMod --> PG
    StaffMod --> PG
    ScheduleMod --> PG
    CarePlanMod --> PG

    FHIR --> AccessPolicies
    AccessPolicies --> Compartments
```

---

## 🔐 Authentication & Authorization Flow

### Two-Phase Registration & Affiliation

```mermaid
sequenceDiagram
    participant User
    participant API
    participant Medplum
    participant PG

    Note over User,PG: Phase 1: Registration (Identity Only)
    User->>API: POST /auth/register {email, password, account_type: "patient"}
    API->>PG: Create user (account_type="patient")
    API->>Medplum: POST /invite {resourceType: "Patient", sendEmail: false}
    Medplum-->>API: Patient/abc + ProjectMembership/123
    API->>Medplum: UPDATE ProjectMembership {parameter: {name: "patient", valueReference: Patient/abc}}
    Medplum-->>API: Updated membership
    API->>PG: Create patient_profile (medplumPatientId, medplumMembershipId)
    API-->>User: JWT + user data

    Note over User,PG: Phase 2: Affiliation (Staff Only)
    User->>API: POST /auth/register {email, password, account_type: "staff"}
    API->>PG: Create user (account_type="staff")
    API->>Medplum: POST /invite {resourceType: "Practitioner", policy: BasePractitionerPolicy}
    Medplum-->>API: Practitioner/xyz + ProjectMembership/456
    API->>PG: Create staff record (pending, no clinic yet)

    Note over User,PG: Clinic Admin Invites Staff
    ClinicAdmin->>API: POST /clinics/:id/invite-staff {email, staffRole, departmentId, locationId}
    API->>Medplum: POST /invite {resourceType: "Practitioner", profile: Practitioner/xyz, forceNewMembership: true, policy: DoctorPolicy, parameter: {name: "organization", valueReference: Organization/clinic-1}}
    Medplum-->>API: New ProjectMembership/789 (clinic-scoped)
    API->>Medplum: CREATE PractitionerRole {practitioner: Practitioner/xyz, organization: Organization/clinic-1, location: Location/cardiology, healthcareService: HealthcareService/consultation}
    Medplum-->>API: PractitionerRole/123
    API->>PG: Update staff (clinicId, departmentId, locationId, medplumPractitionerRoleId, medplumMembershipId, status: "active")
    API-->>ClinicAdmin: Staff affiliation created
```

### Request Flow with On-Behalf-Of

```mermaid
sequenceDiagram
    participant Client
    participant Express
    participant AuthMW
    participant MedplumMW
    participant MedplumClient
    participant MedplumFHIR

    Client->>Express: GET /api/observations?patient=123\nAuthorization: Bearer <JWT>
    Express->>AuthMW: Verify JWT, load user + activeStaff
    AuthMW-->>Express: req.user = {userId, accountType, medplum: {patientId, practitionerId}, activeStaff: {clinicId, medplumPractitionerId}}
    Express->>MedplumMW: Create MedplumContext
    MedplumMW->>MedplumMW: Determine onBehalfOf:\n- Patient: Patient/{patientId}\n- Staff: Practitioner/{medplumPractitionerId}
    MedplumMW->>MedplumMW: Determine organizationId from activeStaff.clinicId
    MedplumMW-->>Express: req.medplum = {client, organizationId, withTenant()}
    Express->>RouteHandler: Handle request
    RouteHandler->>MedplumClient: client.searchResources("Observation", params)
    MedplumClient->>MedplumFHIR: HTTP Request\nHeaders: X-Medplum-On-Behalf-Of: Practitioner/xyz\n      X-Medplum: extended
    MedplumFHIR->>MedplumFHIR: Apply AccessPolicy (Doctor: %organization)
    MedplumFHIR-->>MedplumClient: Filtered results (only clinic's patients)
    MedplumClient-->>RouteHandler: Observation[]
    RouteHandler-->>Client: JSON Response
```

---

## 📊 Data Structures

### PostgreSQL Schema (Core Tables)

```mermaid
erDiagram
    USERS ||--|| PATIENT_PROFILES : "1:1"
    USERS ||--o{ STAFF : "1:N"
    USERS ||--o{ APPOINTMENT_BOOKINGS : "patient"
    USERS ||--o{ PAYMENTS : "1:N"
    USERS ||--o{ WALLETS : "1:1"
    USERS ||--o{ PATIENT_SUBSCRIPTIONS : "1:N"

    CLINICS ||--o{ STAFF : "1:N"
    CLINICS ||--o{ DEPARTMENTS : "1:N"
    CLINICS ||--o{ CLINIC_SHIFTS : "1:N"
    CLINICS ||--o{ APPOINTMENT_BOOKINGS : "1:N"
    CLINICS ||--o{ PROVIDER_SCHEDULES : "1:N"

    STAFF }|--|| DEPARTMENTS : "belongs to"
    STAFF }|--|| CLINIC_SHIFTS : "assigned"

    APPOINTMENT_BOOKINGS }|--|| STAFF : "practitioner"
    APPOINTMENT_BOOKINGS }|--|| USERS : "patient"

    PATIENT_SUBSCRIPTIONS }|--|| SUBSCRIPTION_PLANS : "plan"
    PAYMENTS }|--|| APPOINTMENT_PAYMENTS : "1:N"
    APPOINTMENT_PAYMENTS }|--|| APPOINTMENT_BOOKINGS : "appointment"
    APPOINTMENT_PAYMENTS }|--|| PATIENT_SUBSCRIPTIONS : "subscription"

    WALLETS ||--o{ WALLET_TRANSACTIONS : "1:N"
    REFUNDS }|--|| PAYMENTS : "payment"
```

### PostgreSQL Tables

#### Users & Identity
| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `users` | Core identity | `id`, `email`, `password_hash`, `account_type` (patient\|staff), `session_epoch`, `medplum_patient_id`, `medplum_practitioner_id`, `medplum_membership_id` |
| `patient_profiles` | Patient demographics | `id`, `user_id` (FK), `full_name`, `date_of_birth`, `sex`, `country_code`, `currency` (NGN/CAD/USD, locked), `medplum_patient_id`, `medplum_membership_id` |
| `staff` | Per-clinic staff records | `id`, `user_id`, `clinic_id`, `department_id`, `location_id`, `staff_role` (doctor/nurse/receptionist/lab_admin/pharmacist/clinic_manager), `medplum_practitioner_id`, `medplum_membership_id`, `medplum_practitioner_role_id`, `consultation_fee_ngn/cad/usd`, `status` |

#### Clinic Management
| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `clinics` | Clinic entities | `id`, `name`, `address`, `phone`, `email`, `medplum_organization_id`, `settings` (JSON), `facilities` (JSON) |
| `departments` | Clinic departments | `id`, `clinic_id`, `name`, `description`, `medplum_location_id`, `medplum_healthcare_service_id` |
| `clinic_shifts` | Shift templates | `id`, `clinic_id`, `name`, `start_time`, `end_time`, `days_of_week`, `color` |
| `provider_schedules` | Doctor availability | `id`, `practitioner_id`, `weekday`, `start_time`, `end_time`, `slot_minutes`, `active` |

#### Appointments & Scheduling
| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `appointment_bookings` | Local booking cache | `id`, `booking_key`, `clinic_id`, `practitioner_id`, `patient_id`, `start`, `end`, `service_type_reference`, `appointment_id` (Medplum), `status` |
| `appointment_overrides` | Manual adjustments | `id`, `appointment_uuid`, `status`, `start`, `end`, `note`, `updated_by` |
| `appointment_waitlist` | Waitlist entries | `id`, `patient_id`, `practitioner_id`, `preferred_date`, `reason`, `status` |

#### Payments & Subscriptions
| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `subscription_plans` | Admin-created plans | `id`, `name`, `consultation_count`, `price_ngn/cad/usd`, `validity_days`, `status` |
| `patient_subscriptions` | Purchased plans | `id`, `patient_id`, `plan_id`, `consultations_total`, `consultations_remaining`, `status`, `started_at`, `expires_at` |
| `wallets` | Platform credits | `id`, `user_id`, `balance_minor`, `currency` |
| `wallet_transactions` | Audit trail | `id`, `wallet_id`, `type` (credit/debit), `amount_minor`, `balance_after_minor`, `reference`, `description` |
| `payments` | All payments | `id`, `user_id`, `amount_minor`, `currency`, `status`, `provider` (stripe/wallet/cash), `provider_reference`, `metadata` |
| `refunds` | Refund tracking | `id`, `payment_id`, `amount_minor`, `currency`, `destination` (bank/wallet), `status`, `reason`, `provider_refund_id` |
| `appointment_payments` | Links appointments to payments | `id`, `appointment_id`, `patient_id`, `doctor_id`, `payment_id`, `subscription_id`, `amount_minor`, `currency`, `payment_status` |

#### Pharmacy E-Commerce
| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `pharmacy_catalog` | Drug inventory | `id`, `clinic_id`, `name`, `rxnorm_code`, `manufacturer`, `strength`, `form`, `price_ngn/cad/usd`, `stock_quantity`, `requires_prescription` |
| `pharmacy_orders` | Patient orders | `id`, `patient_id`, `clinic_id`, `status`, `total_minor`, `currency`, `payment_status`, `delivery_type`, `delivery_address` |
| `pharmacy_order_items` | Order line items | `id`, `order_id`, `catalog_id`, `quantity`, `unit_price_minor`, `subtotal_minor` |

#### Lab Marketplace
| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `lab_tests` | Test catalog | `id`, `clinic_id`, `name`, `loinc_code`, `category`, `price_ngn/cad/usd`, `sample_type`, `turnaround_hours`, `home_collection_available`, `home_collection_fee_ngn/cad/usd` |
| `lab_packages` | Test bundles | `id`, `clinic_id`, `name`, `test_ids[]`, `price_ngn/cad/usd`, `discount_percent` |
| `lab_orders` | Patient orders | `id`, `patient_id`, `clinic_id`, `practitioner_id`, `order_number`, `collection_type` (lab_visit/home_collection), `status`, `scheduled_at`, `address` (JSON), `total_amount_minor`, `currency`, `payment_status` |
| `lab_order_items` | Order line items | `id`, `order_id`, `test_id`, `quantity`, `unit_price_minor`, `status`, `result_id` |
| `lab_results` | Results | `id`, `order_id`, `order_item_id`, `patient_id`, `clinic_id`, `practitioner_id`, `medplum_diagnostic_report_id`, `pdf_url`, `observations` (JSON), `status` (draft/verified/final), `verified_by`, `verified_at` |
| `lab_time_slots` | Availability | `id`, `clinic_id`, `day_of_week`, `start_time`, `end_time`, `slot_duration_minutes`, `max_appointments_per_slot` |

#### Content & Communication
| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `banners` | Hero banners | `id`, `title`, `image_url`, `link_url`, `position`, `target_audience`, `start_date`, `end_date`, `is_active`, `sort_order` |
| `health_tips` | Health content | `id`, `title`, `content`, `category`, `tags`, `image_url`, `author_id`, `is_published`, `published_at`, `view_count` |
| `blogs` | Articles | `id`, `title`, `slug`, `excerpt`, `content`, `category`, `tags`, `featured_image_url`, `author_id`, `is_published`, `published_at`, `seo_title`, `seo_description`, `view_count` |
| `content_categories` | Taxonomy | `id`, `name`, `slug`, `description`, `icon`, `color`, `content_type` (health_tip/blog), `is_active`, `sort_order` |

#### Support
| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `support_tickets` | Tickets | `id`, `user_id`, `clinic_id`, `subject`, `description`, `category_id`, `priority`, `status`, `assigned_to`, `tawk_conversation_id`, `resolved_at`, `closed_at` |
| `support_messages` | Thread messages | `id`, `ticket_id`, `user_id`, `message`, `is_from_staff`, `attachments` |
| `support_categories` | Categories | `id`, `name`, `description`, `icon`, `color`, `is_active` |
| `tawk_config` | Tawk.to settings | `id`, `clinic_id`, `property_id`, `widget_id`, `is_active` |

#### Analytics
| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `audit_logs` | Activity log | `id`, `user_id`, `clinic_id`, `action`, `resource_type`, `resource_id`, `old_values`, `new_values`, `ip_address`, `user_agent`, `metadata` |
| `reports` | Report definitions | `id`, `name`, `type`, `clinic_id`, `filters` (JSON), `schedule` (JSON), `is_active`, `created_by`, `last_generated_at` |
| `report_executions` | Run history | `id`, `report_id`, `status`, `result_url`, `error`, `started_at`, `completed_at` |
| `dashboard_widgets` | User dashboards | `id`, `user_id`, `clinic_id`, `widget_type`, `title`, `config` (JSON), `position`, `size`, `is_visible` |

#### Care Plan (Phase 2)
| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `episodes_of_care` | Care episodes | `id`, `patient_id`, `clinic_id`, `managing_practitioner_id`, `medplum_episode_of_care_id`, `type`, `diagnosis` (JSON), `period_start`, `period_end`, `status`, `priority`, `notes` |
| `care_plans` | Care plans | `id`, `episode_of_care_id`, `patient_id`, `clinic_id`, `practitioner_id`, `medplum_care_plan_id`, `title`, `description`, `category`, `status`, `intent`, `period_start`, `period_end` |
| `goals` | Health goals | `id`, `care_plan_id`, `patient_id`, `clinic_id`, `practitioner_id`, `medplum_goal_id`, `description`, `target` (JSON), `status`, `priority`, `start_date`, `due_date`, `outcome` |

#### Queue (Walk-in)
| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `token_queue` | Queue tokens | `id`, `clinic_id`, `patient_id`, `appointment_id`, `token_number`, `status` (waiting/called/served/skipped), `issued_at`, `called_at`, `served_at` |

---

## 🔗 Data Relationships

### Medplum ↔ PostgreSQL Mapping

```mermaid
graph LR
    subgraph "PostgreSQL"
        U[users]
        PP[patient_profiles]
        S[staff]
        C[clinics]
        D[departments]
    end

    subgraph "Medplum FHIR"
        Pat[Patient]
        Prac[Practitioner]
        PR[PractitionerRole]
        Org[Organization]
        Loc[Location]
        HS[HealthcareService]
        Sch[Schedule]
        Appt[Appointment]
        Obs[Observation]
        Cond[Condition]
        SR[ServiceRequest]
        DR[DiagnosticReport]
        MR[MedicationRequest]
        Task[Task]
    end

    U -.->|account_type=patient| PP
    PP -->|medplum_patient_id| Pat
    PP -->|medplum_membership_id| Pat
    U -.->|account_type=staff| S
    S -->|medplum_practitioner_id| Prac
    S -->|medplum_membership_id| Prac
    S -->|medplum_practitioner_role_id| PR
    C -->|medplum_organization_id| Org
    D -->|medplum_location_id| Loc
    D -->|medplum_healthcare_service_id| HS
    S -->|clinic_id| C
    S -->|department_id| D
    PR -.->|practitioner| Prac
    PR -.->|organization| Org
    PR -.->|location| Loc
    PR -.->|healthcareService| HS
    Sch -.->|actor| Prac
    Appt -.->|participant.actor| Pat
    Appt -.->|participant.actor| Prac
    Obs -.->|subject| Pat
    Cond -.->|subject| Pat
    SR -.->|subject| Pat
    SR -.->|requester| Prac
    DR -.->|subject| Pat
    DR -.->|basedOn| SR
    MR -.->|subject| Pat
    MR -.->|requester| Prac
    Task -.->|for| Pat
    Task -.->|focus| DR
    Task -.->|owner| Prac
```

### Key Relationship Rules

| Relationship | Cardinality | Notes |
|-------------|-------------|-------|
| User → PatientProfile | 1:1 | Only if `account_type = "patient"` |
| User → Staff | 1:N | One user can work at multiple clinics |
| Staff → Clinic | N:1 | Each staff row belongs to one clinic |
| Staff → Department | N:1 | Optional, nullable |
| Staff → Location | N:1 | Optional, nullable |
| Clinic → Organization | 1:1 | Created in Medplum during clinic creation |
| Department → Location | 1:1 | Each department is a Medplum Location |
| Department → HealthcareService | 1:1 | Each department has a HealthcareService for scheduling |
| PractitionerRole → Practitioner | N:1 | Doctor can have roles at multiple clinics |
| PractitionerRole → Organization | N:1 | Links doctor to clinic |
| PractitionerRole → Location | N:1 | Links doctor to department |
| PractitionerRole → HealthcareService | N:1 | Links doctor to service type |
| Schedule → Practitioner | N:1 | Availability belongs to practitioner |
| Appointment → Patient/Practitioner | N:N | Many-to-many via participants |

---

## ⚙️ Module Interactions

### Module Dependency Graph

```mermaid
graph TD
    Auth[Auth Module] --> MedplumClient[Medplum Client]
    Auth --> PG[PostgreSQL]

    Provision[Provisioning] --> MedplumClient
    Provision --> PG

    Clinic[Clinic Module] --> MedplumClient
    Clinic --> PG

    Staff[Staff/Clinic-Admin] --> Provision
    Staff --> Clinic
    Staff --> PG

    Schedule[Scheduling] --> MedplumClient
    Schedule --> PG
    Schedule --> Staff

    EMR[EMR/Charting] --> MedplumClient
    EMR --> Schedule
    EMR --> PG

    Lab[Lab Orders] --> MedplumClient
    Lab --> EMR
    Lab --> Schedule
    Lab --> PG

    Rx[Prescriptions] --> MedplumClient
    Rx --> EMR
    Rx --> PG

    Pharmacy[Pharmacy E-Commerce] --> PG
    Pharmacy --> Rx
    Pharmacy --> Payment

    LabMarket[Lab Marketplace] --> PG
    LabMarket --> Lab
    LabMarket --> Payment

    Payment[Payment/Subscriptions] --> PG
    Payment --> Schedule
    Payment --> Pharmacy
    Payment --> LabMarket

    Notification[Notifications] --> PG
    Notification --> Auth
    Notification --> Schedule
    Notification --> Lab
    Notification --> Rx
    Notification --> Pharmacy
    Notification --> LabMarket
    Notification --> Payment

    Content[Content] --> PG

    Support[Support] --> PG
    Support --> Notification

    Analytics[Analytics] --> PG
    Analytics --> Payment
    Analytics --> Schedule
    Analytics --> Lab
    Analytics --> Pharmacy
    Analytics --> LabMarket

    Queue[Queue] --> PG
    Queue --> Notification
    Queue --> Schedule

    CarePlan[Care Plan] --> MedplumClient
    CarePlan --> PG
    CarePlan --> EMR
```

### Critical Path: Appointment Booking

```mermaid
sequenceDiagram
    participant Patient
    participant API
    participant PaymentMod
    participant ScheduleMod
    participant Medplum
    participant PG

    Patient->>API: POST /appointments/book {practitionerId, start, end, serviceType}
    API->>PaymentMod: Check payment/subscription eligibility
    alt Has active subscription
        PaymentMod-->>API: Deduct consultation credit
    else No subscription
        PaymentMod-->>API: Create payment intent (Stripe)
        Patient->>API: Complete payment
        PaymentMod-->>API: Payment confirmed
    end
    API->>ScheduleMod: findAvailability(practitionerId, start, end)
    ScheduleMod->>Medplum: GET Appointment/$find?schedule=...&service-type-reference=...
    Medplum-->>ScheduleMod: Parameters{Bundle: available slots}
    ScheduleMod-->>API: Available slots
    API->>ScheduleMod: bookAppointment(slot, patientId)
    ScheduleMod->>Medplum: POST Appointment/$book {Parameters: {appointment}}
    Medplum-->>ScheduleMod: Bundle{Appointment}
    ScheduleMod->>PG: Create appointment_booking record
    ScheduleMod->>PaymentMod: Link appointment to payment/subscription
    API-->>Patient: Booking confirmed
    API->>NotificationMod: Send appointment_created notification
```

---

## 🔒 Security Model

### Access Policy Matrix

| Resource | Doctor (Clinic) | Patient (Self) | Lab Admin | Pharmacist | Clinic Manager |
|----------|----------------|----------------|-----------|------------|----------------|
| Patient | Read/Update (clinic) | Read/Update (self) | - | - | Read (clinic) |
| Practitioner | Read (clinic) | - | - | - | Read/Update (clinic) |
| PractitionerRole | Read (clinic) | - | - | - | Create/Read/Update (clinic) |
| Organization | Read (clinic) | - | - | - | Read/Update (clinic) |
| Location | Read (clinic) | - | - | - | Read/Update (clinic) |
| HealthcareService | Read (clinic) | Read (all) | Read (all) | Read (all) | Read (clinic) |
| Schedule | Read (clinic) | Read (all) | - | - | Read (clinic) |
| Slot | Read (clinic) | Read (all) | - | - | Read (clinic) |
| Appointment | CRUD (clinic) | RSC (self) | - | - | RUD (clinic) |
| Encounter | CRUD (clinic) | Read (self) | - | - | Read (clinic) |
| Observation | CRUD (clinic) | Read (self) | Create/Read (clinic) | - | Read (clinic) |
| Condition | CRUD (clinic) | Read (self) | - | - | Read (clinic) |
| ServiceRequest | CRUD (clinic) | Read (self) | Read/Update (clinic) | - | Read (clinic) |
| DiagnosticReport | CRUD (clinic) | Read (self) | CRUD (clinic) | - | Read (clinic) |
| MedicationRequest | CRUD (clinic) | Read (self) | - | Read/Update (clinic) | Read (clinic) |
| Task | CRUD (clinic) | Read (self) | Read/Update (clinic) | Read/Update (clinic) | Read (clinic) |

### Compartment Isolation

```mermaid
graph TD
    OrgA[Organization: Clinic A]
    OrgB[Organization: Clinic B]

    DocA[Practitioner: Dr. A] -.->|PractitionerRole| OrgA
    DocB[Practitioner: Dr. B] -.->|PractitionerRole| OrgB

    PatA[Patient: Alice] -.->|managingOrganization| OrgA
    PatB[Patient: Bob] -.->|managingOrganization| OrgB

    ObsA[Observation: Alice's BP] -.->|subject: PatA| ObsA
    ObsB[Observation: Bob's BP] -.->|subject: PatB| ObsB

    DocA -.->|X-Medplum-On-Behalf-Of: Practitioner/Dr.A| Medplum
    Medplum -->|AccessPolicy: %organization| OrgA
    Medplum -.->|Compartment: Patient?_compartment=%organization| PatA ✓
    Medplum -.->|Compartment: Patient?_compartment=%organization| PatB ✗
```

### Multi-Tenant Patient Isolation (Critical)

**Patient-Compartment Binding via `$set-accounts`**

Patients can belong to multiple clinics simultaneously. Clinical resources created at a clinic are tagged with that clinic's Organization via `meta.accounts`, ensuring:

1. **Cumulative accounts**: `linkPatientToClinic()` uses `$set-accounts` with cumulative=true, `propagate=false` — adds clinic without backfilling historical records
2. **Write-time isolation**: `ctx.withTenant()` stamps `meta.accounts = [Organization/clinic-id]` on all clinical creates (Observation, Condition, Encounter, ServiceRequest, DiagnosticReport, MedicationRequest, Task)
3. **Update preservation**: Updates preserve existing `meta.accounts` — resources never leak across clinics
4. **Entry points**: Called at appointment booking, receptionist walk-in, and manual patient enrollment

```mermaid
sequenceDiagram
    participant Patient
    participant ClinicA
    participant ClinicB
    participant Medplum

    Patient->>ClinicA: Book appointment
    ClinicA->>Medplum: linkPatientToClinic(patient, OrgA)
    Medplum-->>ClinicA: Patient.meta.accounts += [OrgA]
    ClinicA->>Medplum: Create Observation (withTenant) → meta.accounts=[OrgA]

    Patient->>ClinicB: Book appointment
    ClinicB->>Medplum: linkPatientToClinic(patient, OrgB)
    Medplum-->>ClinicB: Patient.meta.accounts += [OrgB] (cumulative, no propagate)
    ClinicB->>Medplum: Create Observation (withTenant) → meta.accounts=[OrgB]

    Note over Medplum: ClinicA doctor sees only meta.accounts=[OrgA] resources
    Note over Medplum: ClinicB doctor sees only meta.accounts=[OrgB] resources
```

---

## ✅ Completed Implementation (P0 Fixes)

### 1. Patient-Clinic Linking (`linkPatientToClinic`)
- **File**: `src/module/medplum/medplum.service.ts`
- **Method**: Instance-level `$set-accounts` operation
- **Behavior**: Cumulative account addition, `propagate: false` (no historical backfill)
- **Idempotent**: Safe to call multiple times for same clinic

### 2. Write-Time Tenant Isolation
- **Middleware**: `src/shared/middleware/authenticate.ts` — resolves `organizationId` into `req.medplum`
- **Helper**: `ctx.withTenant()` — auto-stamps `meta.accounts` on FHIR creates
- **Applied in**:
  - `src/module/emr/emr.service.ts` — Observation, Condition, Encounter
  - `src/module/lab/lab.service.ts` — ServiceRequest, DiagnosticReport
  - `src/module/prescription/prescription.service.ts` — MedicationRequest, Task
  - `src/module/receptionist/receptionist.service.ts` — Walk-in appointments
  - `src/module/lab-admin/lab-admin.service.ts` — DiagnosticReport
  - `src/module/pharmacist/pharmacist.service.ts` — MedicationRequest

### 3. Update-Time Account Preservation
All clinical update operations preserve existing `meta.accounts` — resources never leak across clinic boundaries.

### 4. Entry Point Integration
`linkPatientToClinic` called at:
- `src/module/appointment/appointment.service.ts` — Self-service booking
- `src/module/receptionist/receptionist.service.ts` — Walk-in queue
- `src/module/patient/patient.service.ts` — Admin manual enrollment (`enrollPatientToClinic`)

### 5. DB-First Membership Check
Appointment booking validates staff clinic membership via PostgreSQL `staff` table before Medplum operations, using `ctx.organizationId` for Org resolution.

### 6. Transaction Pattern
- `@Transactional()` decorator on all write operations (auto-injects transaction)
- Helper functions use `db` directly — no `tx` parameter threading
- Standardized import: `import { db } from "@db/db.ts"`

### 7. Build Verification
- `npm run build` → **582.7kb bundle** — compiles successfully
- All TypeScript types resolve, no circular dependencies

---

## 💰 Multi-Currency & Subscription Flow

### Currency Assignment

```mermaid
flowchart TD
    Register[Patient Registration] --> Country{Country?}
    Country -->|Nigeria| NGN[Currency: NGN]
    Country -->|Canada| CAD[Currency: CAD]
    Country -->|Other| USD[Currency: USD]
    NGN --> Lock[Lock currency in patient_profiles.currency]
    CAD --> Lock
    USD --> Lock
    Lock --> Immutable[Cannot change country/currency]
```

### Subscription Purchase & Usage

```mermaid
sequenceDiagram
    participant Patient
    participant API
    participant PaymentMod
    participant PG

    Patient->>API: POST /subscriptions/purchase {planId}
    API->>PaymentMod: Get plan pricing in patient's currency
    PaymentMod->>PG: Select price_ngn/cad/usd from subscription_plans
    PaymentMod->>PaymentMod: Create Stripe payment intent
    Patient->>API: Complete payment
    API->>PaymentMod: Verify payment
    PaymentMod->>PG: Create patient_subscription {consultations_total, consultations_remaining, started_at, expires_at}
    PaymentMod->>PG: Create wallet_transaction (credit)
    PaymentMod-->>API: Subscription active
    API-->>Patient: Success

    Note over Patient,API: Later: Booking appointment
    Patient->>API: POST /appointments/book
    API->>PaymentMod: Check active subscription
    PaymentMod->>PG: Find patient_subscription where status=active AND consultations_remaining > 0
    alt Subscription available
        PaymentMod->>PG: Decrement consultations_remaining
        PaymentMod-->>API: Covered by plan
    else No subscription
        PaymentMod-->>API: Requires payment
    end
```

---

## 🏥 Clinical Workflows

### Lab Order → Result → Review

```mermaid
sequenceDiagram
    participant Doctor
    participant API
    participant LabAdmin
    participant Medplum
    participant PG

    Doctor->>API: POST /lab-orders {patientId, orderCode, ...}
    API->>Medplum: CREATE ServiceRequest (tagged with clinic Organization)
    Medplum-->>API: ServiceRequest
    API->>PG: Record EMR author

    LabAdmin->>API: POST /lab-results {orderId, results[]}
    API->>Medplum: CREATE Observations
    API->>Medplum: CREATE DiagnosticReport (links Observations, basedOn ServiceRequest)
    API->>Medplum: CREATE Task {code: "Review Lab Result", owner: Doctor, focus: DiagnosticReport}
    Medplum-->>API: Task created
    API->>PG: Record EMR authors
    API->>Notification: Notify doctor

    Doctor->>API: GET /lab-results/:id/review
    API->>Medplum: SEARCH Task {focus: DiagnosticReport, owner: Doctor}
    Doctor->>API: POST /lab-results/:id/review {status: completed}
    API->>Medplum: UPDATE Task {status: completed}
```

### Prescription → Dispense

```mermaid
sequenceDiagram
    participant Doctor
    participant API
    participant Pharmacist
    participant Medplum
    participant PG

    Doctor->>API: POST /prescriptions {patientId, drug, rxnormCode, dosage, pharmacistId}
    API->>Medplum: CREATE MedicationRequest
    API->>Medplum: CREATE Task {code: "Dispense Medication", owner: Pharmacist, focus: MedicationRequest}
    Medplum-->>API: MedicationRequest + Task
    API->>PG: Record prescription
    API->>Notification: Notify pharmacist

    Pharmacist->>API: GET /prescriptions/:id/dispense
    API->>Medplum: CREATE MedicationDispense {medicationRequest: Prescription, performer: Pharmacist}
    API->>Medplum: UPDATE Task {status: completed}
    Medplum-->>API: Dispense recorded
    API->>PG: Record dispense
```

---

## 📈 Analytics & Reporting

### Data Sources

```mermaid
graph LR
    subgraph "Analytics Service"
        Direction[AnalyticsService]
    end

    PG1[(appointments)]
    PG2[(payments)]
    PG3[(patient_subscriptions)]
    PG4[(wallets)]
    PG5[(lab_orders)]
    PG6[(prescriptions)]
    PG7[(audit_logs)]

    Direction --> PG1
    Direction --> PG2
    Direction --> PG3
    Direction --> PG4
    Direction --> PG5
    Direction --> PG6
    Direction --> PG7

    Direction --> Metrics[Platform Metrics]
    Direction --> ClinicMetrics[Clinic Metrics]
    Direction --> Revenue[Revenue Analytics]
    Direction --> ApptAnalytics[Appointment Analytics]
    Direction --> Reports[Custom Reports]
    Direction --> Widgets[Dashboard Widgets]
```

---

## 🚀 Deployment Architecture

```mermaid
graph TB
    subgraph "Production"
        LB[Load Balancer]
        API1[API Instance 1]
        API2[API Instance 2]
        API3[API Instance N]
        WS[WebSocket Server]
        Cron[Cron Jobs]
    end

    subgraph "Data Layer"
        PG[(PostgreSQL - Primary)]
        PGReplica[(PostgreSQL - Read Replica)]
        Redis[(Redis - Sessions/Cache)]
        MedplumCloud[Medplum Cloud - FHIR Server]
    end

    subgraph "External"
        Stripe[Stripe]
        Email[SendGrid/SES]
        Push[Firebase/FCM]
        Tawk[Tawk.to]
    end

    LB --> API1
    LB --> API2
    LB --> API3
    LB --> WS

    API1 --> PG
    API2 --> PG
    API3 --> PG
    API1 --> Redis
    API2 --> Redis
    API3 --> Redis

    API1 --> MedplumCloud
    API2 --> MedplumCloud
    API3 --> MedplumCloud

    API1 --> Stripe
    API1 --> Email
    API1 --> Push

    WS --> Redis
    WS --> PG

    Cron --> PG
    Cron --> MedplumCloud
```

---

## 📁 Project Structure

```
src/
├── app.ts                          # Express app entry point
├── env.ts                          # Validated environment config
├── config/
│   ├── app/
│   │   ├── swagger.ts              # OpenAPI documentation
│   │   └── routes.ts               # Route registration
│   ├── auth/
│   │   └── jwt.ts                  # JWT sign/verify (RS256)
│   ├── db/
│   │   ├── schema.ts               # Combined schema export
│   │   ├── schema/*.ts             # Table definitions
│   │   ├── db.ts                   # Drizzle instance
│   │   └── transaction.ts          # Transaction wrapper (@Transactional decorator)
│   ├── medplum.ts                  # Medplum client + OBO wrapper
│   ├── redis.ts                    # Redis client
│   └── tenant.ts                   # Tenant context resolution
├── module/
│   ├── auth/                       # JWT auth, registration, OTP
│   ├── medplum/                    # Medplum provisioning, tenant, linkPatientToClinic
│   ├── clinic/                     # Clinic CRUD, settings, shifts
│   ├── clinic-admin/               # Staff invitation, affiliation
│   ├── patient/                    # Patient profiles, enrollment
│   ├── schedule/                   # $find / $book scheduling
│   ├── appointment/                # Booking flow, payments, webhook idempotency
│   ├── queue/                      # Walk-in token queue (WS)
│   ├── emr/                        # Observation, Condition, Encounter (withTenant)
│   ├── lab/                        # ServiceRequest, DiagnosticReport (withTenant)
│   ├── lab-marketplace/            # Test catalog, packages, orders
│   ├── prescription/               # MedicationRequest, dispense Task (withTenant)
│   ├── pharmacist/                 # Pharmacy catalog, orders
│   ├── doctor/                     # Doctor dashboard, patients
│   ├── nurse/                      # Nurse vitals, booking, queue
│   ├── receptionist/               # Front-desk operations (withTenant)
│   ├── payment/                    # Subscriptions, wallet, Stripe
│   ├── notification/               # In-app, email, push
│   ├── content/                    # Banners, health tips, blogs
│   ├── support/                    # Tickets, Tawk.to
│   ├── analytics/                  # Audit, reports, dashboards
│   ├── careplan/                   # EpisodeOfCare, CarePlan, Goal
│   └── admin/                      # Platform admin, multi-clinic
├── shared/
│   ├── middleware/
│   │   ├── authenticate.ts         # JWT → user + MedplumContext (organizationId)
│   │   ├── role-guard.ts           # Role-based access
│   │   └── validate.ts             # Zod validation
│   ├── util/
│   │   ├── async-handler.ts        # Express async wrapper
│   │   └── fhir-mapper.ts          # FHIR reference helpers
│   ├── types/                      # Shared TypeScript types
│   ├── schemas/                    # Shared Zod schemas
│   ├── error/                      # Error classes + helpers
│   └── http.ts                     # Request type definitions
├── medplum/
│   └── access-policies/            # Doctor, Patient JSON policies
└── drizzle.config.ts               # Migration config
```

---

## 🔧 Key Configuration

### Environment Variables

```env
# App
NODE_ENV=production
PORT=3000
APP_URL=https://api.e-dokita.com

# Database
DATABASE_URL=postgresql://user:pass@host:5432/edokita

# Redis
REDIS_URL=redis://localhost:6379

# Medplum
MEDPLUM_BASE_URL=https://api.medplum.com
MEDPLUM_CLIENT_ID=your_client_id
MEDPLUM_CLIENT_SECRET=your_client_secret
MEDPLUM_PROJECT_ID=your_project_id
MEDPLUM_DOCTOR_POLICY_ID=access_policy_id
MEDPLUM_NURSE_POLICY_ID=access_policy_id
MEDPLUM_RECEPTIONIST_POLICY_ID=access_policy_id
MEDPLUM_LAB_ADMIN_POLICY_ID=access_policy_id
MEDPLUM_PHARMACIST_POLICY_ID=access_policy_id
MEDPLUM_CLINIC_MANAGER_POLICY_ID=access_policy_id
MEDPLUM_PATIENT_POLICY_ID=access_policy_id
MEDPLUM_BASE_PRACTITIONER_POLICY_ID=access_policy_id

# JWT (RS256)
APP_JWT_PRIVATE_KEY=-----BEGIN PRIVATE KEY-----
APP_JWT_PUBLIC_KEY=-----BEGIN PUBLIC KEY-----
APP_JWT_ISSUER=e-dokita
APP_JWT_AUDIENCE=e-dokita-api
APP_JWT_KID=edokita-api-key-1

# Stripe
STRIPE_SECRET_KEY=sk_live_...
STRIPE_WEBHOOK_SECRET=whsec_...

# Email
SMTP_HOST=smtp.sendgrid.net
SMTP_PORT=587
SMTP_USER=apikey
SMTP_PASS=SG.xxx
EMAIL_FROM=noreply@e-dokita.com

# Push (Firebase)
FIREBASE_PROJECT_ID=your-project
FIREBASE_PRIVATE_KEY=...
FIREBASE_CLIENT_EMAIL=...

# Tawk.to
TAWK_PROPERTY_ID=your_property_id
```

---

## 📝 Summary

| Layer | Technology | Purpose |
|-------|------------|---------|
| **API** | Express + TypeScript | REST endpoints, WebSocket |
| **Auth** | JWT (RS256) + OTP | Stateless authentication |
| **Clinical Data** | Medplum FHIR | HIPAA-compliant, compartmentalized |
| **Business Data** | PostgreSQL + Drizzle ORM | Payments, subscriptions, e-commerce |
| **Scheduling** | Medplum $find/$book | Standards-based, conflict-free |
| **Real-time** | WebSocket (ws) | Walk-in queue, live updates |
| **Payments** | Stripe + Wallet | Multi-currency, subscription credits |
| **Notifications** | In-app + Email + Push | Multi-channel |
| **Search/Analytics** | PostgreSQL + Custom | Reports, dashboards, audit |
| **Multi-Tenancy** | `meta.accounts` + `%organization` | Patient-clinic binding, zero data leakage |

**Core Principle**: Medplum owns clinical data with compartment-based isolation; PostgreSQL owns business logic. The bridge is `X-Medplum-On-Behalf-Of` header and `meta.accounts` tagging.

**Critical Guarantee**: A patient's records at Clinic A are cryptographically isolated from Clinic B via `meta.accounts` compartment tagging — enforced at write-time (`withTenant()`), preserved at update-time, and validated at read-time via AccessPolicy `%organization` compartment.