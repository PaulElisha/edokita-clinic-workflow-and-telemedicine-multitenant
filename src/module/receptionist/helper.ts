/** @format */

import type { Appointment } from "@medplum/fhirtypes";
import type { MedplumContext } from "@medplum";

type FhirAppointment = Appointment;

export function buildAppointmentResource(input: {
  patientId: string;
  practitionerId?: string;
  serviceType?: string;
  appointmentType?: string;
  reasonCode?: string;
  start: string;
  end: string;
  minutesDuration?: number;
  status?: "proposed" | "pending" | "booked" | "arrived" | "fulfilled" | "cancelled" | "noshow" | "entered-in-error";
  comment?: string;
}): FhirAppointment {
  const participants: Array<{ actor: { reference: string }; status: "accepted" | "declined" | "tentative" | "needs-action" }> = [
    {
      actor: { reference: `Patient/${input.patientId}` },
      status: "accepted",
    },
  ];

  if (input.practitionerId) {
    participants.push({
      actor: { reference: `Practitioner/${input.practitionerId}` },
      status: "accepted",
    });
  }

  return {
    resourceType: "Appointment",
    status: input.status || "booked",
    serviceType: input.serviceType
      ? [
          {
            coding: [
              {
                system: "http://terminology.hl7.org/CodeSystem/service-type",
                code: input.serviceType,
                display: input.serviceType,
              },
            ],
          },
        ]
      : undefined,
    appointmentType: input.appointmentType
      ? {
          coding: [
            {
              system: "http://terminology.hl7.org/CodeSystem/v2-0276",
              code: input.appointmentType,
              display: input.appointmentType,
            },
          ],
        }
      : undefined,
    reasonCode: input.reasonCode
      ? [
          {
            coding: [
              {
                system: "http://terminology.hl7.org/CodeSystem/v3-ActReason",
                code: input.reasonCode,
                display: input.reasonCode,
              },
            ],
          },
        ]
      : undefined,
    participant: participants,
    start: input.start,
    end: input.end,
    minutesDuration: input.minutesDuration,
    comment: input.comment,
  };
}

export async function fetchPatientAppointments(
  patientId: string,
  ctx: MedplumContext,
): Promise<FhirAppointment[]> {
  const appointments = await ctx.client.searchResources("Appointment", {
    patient: patientId,
    _count: 100,
    _sort: "start",
  });
  return appointments;
}