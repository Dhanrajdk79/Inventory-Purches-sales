// Shared display helpers.

export const formatCurrency = (amount: string | number | null | undefined) =>
  `₹${Number(amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export const formatDate = (value: string | null | undefined) =>
  value ? new Date(value).toLocaleDateString('en-IN') : '—';

export const formatDateTime = (value: string | null | undefined) =>
  value
    ? new Date(value).toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : '—';

// "Wireless Mouse" or "Cotton T-Shirt (Red / M)"
export const productLabel = (product: {
  name: string;
  variant?: string | null;
}) => (product.variant ? `${product.name} (${product.variant})` : product.name);

// API lists may come back bare or wrapped ({ value } / { data }).
export function toList<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === 'object') {
    const wrapped = data as { value?: unknown; data?: unknown };
    if (Array.isArray(wrapped.value)) return wrapped.value as T[];
    if (Array.isArray(wrapped.data)) return wrapped.data as T[];
  }
  return [];
}

// Today as yyyy-mm-dd in local time (for <input type="date">).
export const todayInput = () => {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 10);
};

// A document number such as PO-20261218-483920 (prefix-date-time).
export const newDocumentNumber = (prefix: string) => {
  const now = new Date();
  const date = todayInput().replace(/-/g, '');
  return `${prefix}-${date}-${now.getTime().toString().slice(-6)}`;
};

// Human label for an enum value: PARTIALLY_RECEIVED -> Partially received
export const enumLabel = (value: string) =>
  value.charAt(0) + value.slice(1).toLowerCase().replace(/_/g, ' ');
