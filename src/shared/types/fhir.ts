/** @format */
import type {
  Address,
  AllergyIntolerance,
  Appointment,
  Bundle,
  CapabilityStatement,
  CodeableConcept,
  Condition,
  DiagnosticReport,
  DocumentReference,
  Encounter,
  HumanName,
  Immunization,
  MedicationDispense,
  MedicationRequest,
  Observation,
  OperationOutcome,
  Organization,
  Patient,
  Practitioner,
  PractitionerRole,
  Procedure,
  Quantity,
  Reference,
  Resource,
  ResourceType,
  ServiceRequest,
  Specimen,
  Task,
  ValueSet,
} from "@medplum/fhirtypes";

export type FhirAddress = Address;
export type FhirAllergyIntolerance = AllergyIntolerance;
export type FhirAppointment = Appointment;
export type FhirBundle = Bundle;
export type FhirCapabilityStatement = CapabilityStatement;
export type FhirCodeableConcept = CodeableConcept;
export type FhirCondition = Condition;
export type FhirDiagnosticReport = DiagnosticReport;
export type FhirDocumentReference = DocumentReference;
export type FhirEncounter = Encounter;
export type FhirHumanName = HumanName;
export type FhirImmunization = Immunization;
export type FhirMedicationDispense = MedicationDispense;
export type FhirMedicationRequest = MedicationRequest;
export type FhirObservation = Observation;
export type FhirOperationOutcome = OperationOutcome;
export type FhirOrganization = Organization;
export type FhirPatient = Patient;
export type FhirPractitioner = Practitioner;
export type FhirPractitionerRole = PractitionerRole;
export type FhirProcedure = Procedure;
export type FhirQuantity = Quantity;
export type FhirReference = Reference;
export type FhirResource = Resource;
export type FhirResourceType = ResourceType;
export type FhirServiceRequest = ServiceRequest;
export type FhirSpecimen = Specimen;
export type FhirTask = Task;
export type FhirValueSet = ValueSet;

export type FhirClinicalResource =
  | Condition
  | AllergyIntolerance
  | MedicationRequest
  | Immunization
  | Procedure;
