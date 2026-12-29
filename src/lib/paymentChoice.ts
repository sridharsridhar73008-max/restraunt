export type PreferredPayMethod = 'cash' | 'gpay' | 'phonepe';

export const PREFERRED_PAY_OPTIONS: Array<{
  id: PreferredPayMethod;
  label: string;
  sublabel: string;
  tag: string;
}> = [
  { id: 'cash', label: 'Cash', sublabel: 'Offline', tag: '[Pay: Cash]' },
  { id: 'gpay', label: 'GPay', sublabel: 'Google Pay', tag: '[Pay: GPay]' },
  { id: 'phonepe', label: 'PhonePe', sublabel: 'UPI App', tag: '[Pay: PhonePe]' },
];

export function encodePaymentPreference(
  method: PreferredPayMethod,
  roundNotes: string,
): string {
  const option = PREFERRED_PAY_OPTIONS.find((o) => o.id === method);
  const tag = option?.tag ?? '';
  const trimmed = roundNotes.trim();
  if (!tag) return trimmed;
  return trimmed ? `${tag} ${trimmed}` : tag;
}

export function extractPaymentPreference(notes: string | null | undefined): {
  method: PreferredPayMethod | null;
  label: string | null;
  cleanNotes: string;
} {
  const raw = notes ?? '';
  const match = raw.match(/\[Pay:\s*(Cash|GPay|PhonePe)\]\s*/i);
  if (!match) {
    return { method: null, label: null, cleanNotes: raw.trim() };
  }
  const normalized = match[1].toLowerCase();
  const method: PreferredPayMethod =
    normalized === 'cash' ? 'cash' : normalized === 'gpay' ? 'gpay' : 'phonepe';
  const label = method === 'cash' ? 'Cash' : method === 'gpay' ? 'GPay' : 'PhonePe';
  return {
    method,
    label,
    cleanNotes: raw.replace(match[0], '').trim(),
  };
}
