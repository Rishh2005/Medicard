const SENSITIVE_PATIENT_FIELDS = [
  "id",
  "identifier",
  "telecom",
  "address",
  "photo",
  "contact",
  "communication",
] as const;

export function maskPatient(patient: Record<string, unknown>): Record<string, unknown> {
  const masked: Record<string, unknown> = { ...patient };
  for (const field of SENSITIVE_PATIENT_FIELDS) {
    delete masked[field];
  }
  if ("name" in masked) {
    masked.name = [{ text: "Protected" }];
  }
  return masked;
}
