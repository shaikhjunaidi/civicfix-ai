import type { ComplaintStatus, PriorityLevel } from '../types';

const STATUS_STYLES: Record<string, string> = {
  SUBMITTED: 'bg-stone-100 text-stone-800 border-stone-300',
  UNDER_REVIEW: 'bg-amber-50 text-amber-900 border-amber-200',
  APPROVED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  ASSIGNED: 'bg-sky-50 text-sky-900 border-sky-200',
  IN_PROGRESS: 'bg-teal-50 text-teal-900 border-teal-200',
  AWAITING_VERIFICATION: 'bg-amber-100/80 text-amber-950 border-amber-300',
  RESOLVED: 'bg-[#146C43]/12 text-[#146C43] border-[#146C43]/30',
  REJECTED: 'bg-red-50 text-red-800 border-red-200',
  RETURNED_FOR_REWORK: 'bg-orange-50 text-orange-900 border-orange-300',
  MERGED: 'bg-zinc-100 text-zinc-600 border-zinc-300',
  ESCALATED: 'bg-red-100 text-red-900 border-red-300',
};

const PRIORITY_STYLES: Record<string, string> = {
  CRITICAL: 'bg-red-600 text-white border-red-700',
  HIGH: 'bg-amber-600 text-white border-amber-700',
  MEDIUM: 'bg-stone-700 text-white border-stone-800',
  LOW: 'bg-stone-200 text-stone-800 border-stone-300',
};

export function StatusBadge({ status }: { status: ComplaintStatus | string }) {
  const cls = STATUS_STYLES[status] || 'bg-stone-100 text-stone-800 border-stone-300';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold tracking-wide uppercase ${cls}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" />
      {status.replace(/_/g, ' ')}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: PriorityLevel | string }) {
  const cls = PRIORITY_STYLES[priority] || 'bg-stone-200 text-stone-800 border-stone-300';
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold tracking-wider uppercase ${cls}`}
    >
      {priority}
    </span>
  );
}
