'use client';

import { Calendar, ChevronLeft, ChevronRight, Clock3 } from 'lucide-react';
import type { WeekOption } from '@/lib/date-weeks';

interface WeekRangeBarProps {
  mode: 'weekly' | 'all30d';
  weekIndex: number;
  weeks: WeekOption[];
  accent?: 'amber' | 'indigo';
  onModeChange: (mode: 'weekly' | 'all30d') => void;
  onWeekChange: (nextIndex: number) => void;
}

export function WeekRangeBar({
  mode,
  weekIndex,
  weeks,
  accent = 'amber',
  onModeChange,
  onWeekChange,
}: WeekRangeBarProps) {
  const activeBtn =
    accent === 'indigo'
      ? 'bg-indigo-700 text-white shadow-sm'
      : 'bg-amber-800 text-white shadow-sm';
  const borderClass = accent === 'indigo' ? 'border-indigo-200/80' : 'border-amber-200/80';

  const canGoOlder = weekIndex < weeks.length - 1;
  const canGoNewer = weekIndex > 0;

  return (
    <div
      className={`flex flex-col gap-2.5 rounded-2xl border bg-white p-3 shadow-sm sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-4 ${borderClass}`}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="grid grid-cols-2 rounded-xl border border-slate-200 bg-slate-50 p-1 sm:inline-flex">
          <button
            type="button"
            onClick={() => onModeChange('weekly')}
            className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              mode === 'weekly' ? activeBtn : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Calendar className="h-3.5 w-3.5 shrink-0" />
            Weekly Data
          </button>
          <button
            type="button"
            onClick={() => onModeChange('all30d')}
            className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              mode === 'all30d' ? activeBtn : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All (30 Days)
          </button>
        </div>

        {mode === 'weekly' && weeks.length > 0 && (
          <div className="flex w-full items-center gap-1.5 sm:w-auto">
            <button
              type="button"
              disabled={!canGoOlder}
              onClick={() => onWeekChange(weekIndex + 1)}
              className="inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 sm:py-1.5"
              title="Previous (older) week"
              aria-label="Previous week"
            >
              <ChevronLeft className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              <span className="hidden sm:inline">Prev Week</span>
            </button>

            <select
              aria-label="Select week"
              value={weekIndex}
              onChange={(e) => onWeekChange(Number(e.target.value))}
              className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-800 sm:flex-none sm:px-3 sm:py-1.5"
            >
              {weeks.map((w) => (
                <option key={w.index} value={w.index}>
                  {w.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={!canGoNewer}
              onClick={() => onWeekChange(weekIndex - 1)}
              className="inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 sm:py-1.5"
              title="Next (newer) week"
              aria-label="Next week"
            >
              <span className="hidden sm:inline">Next Week</span>
              <ChevronRight className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
            </button>
          </div>
        )}
      </div>

      <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-medium text-slate-600">
        <Clock3 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        <span>Auto-removed after 30 days (1 month)</span>
      </div>
    </div>
  );
}
