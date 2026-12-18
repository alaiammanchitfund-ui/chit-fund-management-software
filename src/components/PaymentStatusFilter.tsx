import { t as tr } from '@/lib/language';

import { formatINR } from '@shared/money';

export type PaymentState = 'PAID' | 'UNPAID' | 'PARTIALLY_PAID';
export type PaymentFilter = 'ALL' | PaymentState;
const labels = { PAID: 'Paid', UNPAID: 'Unpaid', PARTIALLY_PAID: 'Partially Paid' };

export function installmentStatus(balance: number, paid: number): PaymentState {
  return balance <= 0 ? 'PAID' : paid > 0 ? 'PARTIALLY_PAID' : 'UNPAID';
}

export function PaymentLabel({ status, balance }: { status: PaymentState; balance: number }) {
  const color = status === 'PAID' ? 'text-emerald-700' : status === 'UNPAID' ? 'text-amber-800' : 'text-blue-800';
  return <span className={'text-sm font-semibold ' + color}>
    {tr(labels[status])}
    {status === 'PARTIALLY_PAID' && <span className="block">{tr('Remaining')} {formatINR(balance)}</span>}
  </span>;
}

export function matchesPaymentStatus(filter: PaymentFilter, status: string) {
  const state = status === 'PARTIALLY_PAID' || status === 'PAID' ? status : 'UNPAID';
  return filter === 'ALL' || filter === state;
}

export function PaymentStatusFilter({ value, onChange }: {
  value: PaymentFilter;
  onChange: (filter: PaymentFilter) => void;
}) {
  return (
    <div role="group" aria-label={tr('Payment Status')} className="flex flex-wrap items-center gap-2">
      <span className="text-sm font-semibold text-slate-700">{tr('Payment Status')}</span>
      {(['PAID', 'UNPAID', 'PARTIALLY_PAID'] as const).map(status => (
        <button
          key={status}
          type="button"
          aria-pressed={value === status}
          onClick={() => onChange(value === status ? 'ALL' : status)}
          className={`min-h-10 rounded-lg border px-4 text-sm font-semibold cursor-pointer ${value === status
            ? status === 'PAID' ? 'bg-emerald-700 border-emerald-700 text-white' : status === 'PARTIALLY_PAID' ? 'bg-blue-800 border-blue-800 text-white' : 'bg-amber-800 border-amber-800 text-white'
            : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'}`}
        >
          {tr(labels[status])}
        </button>
      ))}
    </div>
  );
}
