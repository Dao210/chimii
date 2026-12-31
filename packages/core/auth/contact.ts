/** Keep the two verification channels mutually exclusive on the wire. */
export type LoginContact =
  | { phone: string; email?: never }
  | { email: string; phone?: never };

export function normalizeLoginPhone(raw: string): string {
  const phone = raw.trim().replace(/[ ()-]/g, "").replace(/^(?:\+86|0086)/, "");
  return /^1[3-9][0-9]{9}$/.test(phone) ? phone : "";
}

export function maskedLoginPhone(phone: string): string {
  return phone.slice(0, 3) + "****" + phone.slice(-4);
}
