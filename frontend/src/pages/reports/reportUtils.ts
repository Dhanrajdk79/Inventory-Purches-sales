// Shared helpers for the report tabs.

export interface Period {
  from: string; // yyyy-mm-dd or ''
  to: string; // yyyy-mm-dd or ''
}

export type PeriodPreset = 'ALL' | '7' | '30' | '90' | 'CUSTOM';

const isoDate = (date: Date) => {
  const local = new Date(date);
  local.setMinutes(local.getMinutes() - local.getTimezoneOffset());
  return local.toISOString().slice(0, 10);
};

// The from/to dates of a preset ("last 30 days" includes today).
export function presetPeriod(preset: PeriodPreset, custom: Period): Period {
  if (preset === 'ALL') return { from: '', to: '' };
  if (preset === 'CUSTOM') return custom;
  const start = new Date();
  start.setDate(start.getDate() - (Number(preset) - 1));
  return { from: isoDate(start), to: isoDate(new Date()) };
}

// Whether a timestamp falls inside the period (both ends inclusive, local time).
export function inPeriod(value: string | null | undefined, period: Period) {
  if (!period.from && !period.to) return true;
  if (!value) return false;
  const time = new Date(value).getTime();
  if (Number.isNaN(time)) return false;
  if (period.from && time < new Date(`${period.from}T00:00:00`).getTime()) return false;
  if (period.to && time > new Date(`${period.to}T23:59:59.999`).getTime()) return false;
  return true;
}

export const periodLabel = (period: Period) =>
  !period.from && !period.to
    ? 'All time'
    : `${period.from || 'start'} to ${period.to || 'today'}`;

// Download rows as a CSV file (UTF-8 with BOM so Excel shows ₹ correctly).
export function downloadCsv(
  filename: string,
  headers: string[],
  rows: (string | number | null | undefined)[][],
) {
  const csv = [headers, ...rows]
    .map((row) => row.map((value) => `"${String(value ?? '').replace(/"/g, '""')}"`).join(','))
    .join('\r\n');

  const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filename}-${isoDate(new Date())}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export const money = (value: unknown) => Number(value ?? 0) || 0;

// Table class names used by every report table.
export const TH = 'px-4 py-3';
export const TD = 'px-4 py-3';
export const TABLE = 'w-full text-left text-sm';
export const THEAD = 'bg-gray-50 text-xs uppercase text-gray-500';
