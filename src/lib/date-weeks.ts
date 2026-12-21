export interface WeekOption {
  index: number; // 0 = current week, 1 = last week, ...
  label: string;
  rangeLabel: string;
  fromIso: string;
  toIso: string;
  fromDate: string; // YYYY-MM-DD
  toDate: string; // YYYY-MM-DD
}

const SHORT_DATE_FMT = new Intl.DateTimeFormat('en-IN', {
  day: '2-digit',
  month: 'short',
});

function toYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Returns Monday 00:00:00.000 local time for the week containing `date`.
 */
export function startOfWeekMonday(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
  const day = d.getDay(); // 0 = Sun, 1 = Mon, ...
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

/**
 * Generates selectable Monday–Sunday weeks covering the 30-day (1 month) retention window.
 */
export function getRecentWeekOptions(referenceDate = new Date(), retentionDays = 30): WeekOption[] {
  const currentWeekStart = startOfWeekMonday(referenceDate);
  const retentionCutoff = new Date(referenceDate.getTime() - retentionDays * 86400 * 1000);
  const options: WeekOption[] = [];

  for (let i = 0; i < 6; i++) {
    const start = new Date(currentWeekStart);
    start.setDate(currentWeekStart.getDate() - i * 7);

    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    end.setHours(23, 59, 59, 999);

    // Stop once an entire week is strictly older than the 30-day retention window
    if (end < retentionCutoff) break;

    const rangeLabel = `${SHORT_DATE_FMT.format(start)} – ${SHORT_DATE_FMT.format(end)}`;
    const label =
      i === 0
        ? `This Week (${rangeLabel})`
        : i === 1
          ? `Last Week (${rangeLabel})`
          : `${i} Weeks Ago (${rangeLabel})`;

    options.push({
      index: i,
      label,
      rangeLabel,
      fromIso: start.toISOString(),
      toIso: end.toISOString(),
      fromDate: toYmd(start),
      toDate: toYmd(end),
    });
  }

  return options;
}
