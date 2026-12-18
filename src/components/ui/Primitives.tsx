import { t as tr } from '@/lib/language';
import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  CircleCheck,
  Building2,
  CalendarDays,
  CreditCard,
  Gavel,
  History,
  Layers,
  Receipt,
  Settings,
  ShieldCheck,
  UserRound,
  Users,
  type LucideIcon,
  Clock,
  CircleAlert,
  Lock,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import { formatINR } from '@shared/money';

// --- Button ---
type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: React.ReactNode;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  children,
  className = '',
  disabled,
  ...rest
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 font-medium rounded-lg transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-offset-1 disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer';
  const variants: Record<ButtonVariant, string> = {
    primary: 'bg-[#14243A] text-white hover:bg-[#1C3352] focus:ring-[#3676B8] shadow-xs',
    secondary:
      'bg-white text-[#182230] border border-[#CBD5E1] hover:bg-[#F8FAFC] hover:border-[#94A3B8] focus:ring-[#3676B8]',
    danger: 'bg-[#D94B4B] text-white hover:bg-[#C03D3D] focus:ring-[#D94B4B]',
    ghost: 'bg-transparent text-[#244A73] hover:bg-[#EEF2F7] focus:ring-[#3676B8]',
  };
  const sizes: Record<ButtonSize, string> = {
    sm: 'min-h-10 sm:min-h-9 text-[13px] px-3 py-2',
    md: 'min-h-11 sm:min-h-10 text-sm px-3.5 py-2',
    lg: 'min-h-11 text-base px-5 py-2.5',
  };

  return (
    <button
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
      disabled={disabled || loading}
      {...rest}
    >
      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : icon}
      {children}
    </button>
  );
}

// --- Card ---
export function Card({
  children,
  className = '',
  title,
  subtitle,
  action,
  noPadding = false,
}: {
  children: React.ReactNode;
  className?: string;
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  noPadding?: boolean;
}) {
  return (
    <div
      className={`bg-white border border-[#E2E8F0] rounded-lg shadow-card transition-shadow duration-150 ${className}`}
    >
      {(title || action) && (
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            {title && <h3 className="text-sm font-semibold text-[#182230]">{title}</h3>}
            {subtitle && <p className="text-xs text-[#758195] mt-0.5">{subtitle}</p>}
          </div>
          {action && <div className="flex flex-wrap items-center gap-2 shrink-0 max-w-full">{action}</div>}
        </div>
      )}
      <div className={noPadding ? '' : 'p-4 sm:p-5'}>{children}</div>
    </div>
  );
}

// --- Badge ---
export type BadgeTone = 'neutral' | 'navy' | 'info' | 'success' | 'warning' | 'danger';

export function Badge({
  children,
  tone = 'neutral',
  className = '',
}: {
  children: React.ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  const tones: Record<BadgeTone, string> = {
    neutral: 'bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]',
    navy: 'bg-[#14243A]/10 text-[#14243A] border-[#14243A]/20',
    info: 'bg-[#3676B8]/10 text-[#244A73] border-[#3676B8]/25',
    success: 'bg-[#16865C]/10 text-[#106344] border-[#16865C]/25',
    warning: 'bg-[#D99A28]/12 text-[#805500] border-[#D99A28]/30',
    danger: 'bg-[#D94B4B]/10 text-[#C03D3D] border-[#D94B4B]/25',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs font-semibold rounded border ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function statusBadge(status: string) {
  const code = (status || '').toUpperCase().replace(/^OVERDUE$/, 'UNPAID');
  const label = code.replace(/_/g, ' ').toLowerCase().replace(/^./, (letter) => letter.toUpperCase());
  let tone: BadgeTone = 'neutral';
  if (['ACTIVE', 'PAID', 'COMPLETED', 'FINALIZED', 'PAYOUT_COMPLETED'].includes(code)) tone = 'success';
  if (['PENDING', 'PARTIALLY_PAID', 'PENDING_VERIFICATION', 'INACTIVE'].includes(code)) tone = 'warning';
  if (['COMPANY_RESERVED', 'RESERVED'].includes(code)) tone = 'navy';
  if (['UNPAID', 'FAILED', 'REVERSED', 'BLACKLISTED', 'CANCELLED'].includes(code)) tone = 'danger';
  const Icon = { success: CircleCheck, warning: Clock, danger: CircleAlert, navy: Lock, neutral: null }[tone];
  return (
    <Badge tone={tone}>
      {Icon && <Icon size={14} aria-hidden="true" />}
      {tr(label)}
    </Badge>
  );
}

// --- CurrencyText ---
export function CurrencyText({
  paise,
  showSign = false,
  className = '',
}: {
  paise: number;
  showSign?: boolean;
  className?: string;
}) {
  return <span className={`tabular-nums ${className}`}>{formatINR(paise ?? 0, { showSign })}</span>;
}

// --- Form Fields ---
export function InputField({
  label,
  required,
  error,
  hint,
  className = '',
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
}) {
  const generatedId = React.useId();
  const id = props.id ?? generatedId;
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-sm font-semibold text-[#182230] mb-1.5">
        {label}
        {required && <span className="text-[#B42318] ml-0.5">*</span>}
      </label>
      <input
        {...props}
        id={id}
        aria-required={required}
        aria-invalid={Boolean(error)}
        className={`w-full min-h-11 sm:min-h-10 px-3 py-2 text-sm bg-white border rounded-lg text-[#182230] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#3676B8]/25 focus:border-[#3676B8] transition-colors ${
          error ? 'border-[#D94B4B]' : 'border-[#CBD5E1]'
        }`}
      />
      {hint && !error && <p className="text-[11px] text-[#758195] mt-1">{hint}</p>}
      {error && <p className="text-sm text-[#B42318] mt-1">{error}</p>}
    </div>
  );
}

export function SelectField({
  label,
  required,
  error,
  children,
  className = '',
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & {
  label: string;
  required?: boolean;
  error?: string;
  children: React.ReactNode;
}) {
  const generatedId = React.useId();
  const id = props.id ?? generatedId;
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-sm font-semibold text-[#182230] mb-1.5">
        {label}
        {required && <span className="text-[#B42318] ml-0.5">*</span>}
      </label>
      <select
        {...props}
        id={id}
        aria-required={required}
        aria-invalid={Boolean(error)}
        className={`w-full min-h-11 sm:min-h-10 px-3 py-2 text-sm bg-white border rounded-lg text-[#182230] focus:outline-none focus:ring-2 focus:ring-[#3676B8]/25 focus:border-[#3676B8] transition-colors ${
          error ? 'border-[#D94B4B]' : 'border-[#CBD5E1]'
        }`}
      >
        {children}
      </select>
      {error && <p className="text-sm text-[#B42318] mt-1">{error}</p>}
    </div>
  );
}

// --- Modal ---
export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  size = 'md',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}) {
  if (!open) return null;
  const widths = {
    sm: 'max-w-md',
    md: 'max-w-xl',
    lg: 'max-w-3xl',
    xl: 'max-w-5xl',
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-[#14243A]/45 backdrop-blur-[1px] animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`bg-white w-full ${widths[size]} rounded-lg shadow-xl border border-[#E2E8F0] max-h-[92dvh] flex flex-col overflow-hidden`}
      >
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-[#E2E8F0] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-[#182230] break-words">{title}</h3>
            {subtitle && <p className="text-xs text-[#758195] mt-0.5 break-words">{subtitle}</p>}
          </div>
          <button
            type="button"
            aria-label={tr("Close")}
            onClick={onClose}
            className="min-h-10 min-w-10 sm:min-h-9 sm:min-w-9 flex items-center justify-center p-2 text-[#758195] hover:text-[#182230] rounded-md hover:bg-[#F1F5F9] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 sm:p-5 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

// --- ConfirmDialog ---
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = tr("Confirm"),
  tone = 'primary',
  loading = false,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  tone?: 'primary' | 'danger';
  loading?: boolean;
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} size="sm">
      <p className="text-sm text-[#475569] leading-relaxed">{message}</p>
      <div className="mt-5 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 [&>button]:w-full sm:[&>button]:w-auto">
        <Button variant="secondary" onClick={onClose} disabled={loading}>
          {tr("Cancel")}
        </Button>
        <Button
          variant={tone === 'danger' ? 'danger' : 'primary'}
          onClick={onConfirm}
          loading={loading}
        >
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}

// --- Tabs ---
const tabIcons: Partial<Record<string, LucideIcon>> = {
  overview: UserRound, kyc: ShieldCheck, memberships: Users, groups: Layers,
  payments: CreditCard, receipts: Receipt, dues: Clock, activity: History, history: History,
  auctions: Gavel, standard: CalendarDays, schedule: CalendarDays, company: Building2,
  financial: Settings, confirmations: CircleCheck, audit: History,
};

export function Tabs<T extends string>({
  tabs,
  active,
  onChange,
}: {
  tabs: Array<{ id: T; label: string; count?: number }>;
  active: T;
  onChange: (id: T) => void;
}) {
  return (
    <div className="border-b border-[#E2E8F0] flex items-center gap-1 overflow-x-auto no-scrollbar">
      {tabs.map((tab) => {
        const isActive = tab.id === active;
        const Icon = tabIcons[tab.id];
        return (
          <button
            key={tab.id}
            type="button"
            aria-pressed={isActive}
            onClick={() => onChange(tab.id)}
            className={`min-h-11 px-2.5 py-2.5 text-sm font-semibold border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
              isActive
                ? 'border-[#14243A] text-[#14243A]'
                : 'border-transparent text-[#475569] hover:text-[#182230]'
            }`}
          >
            {Icon && <Icon size={16} aria-hidden="true" className="inline-block mr-1.5 align-text-bottom" />}
            {tab.label}
            {tab.count !== undefined && (
              <span
                className={`ml-1.5 px-1.5 py-0.5 text-[10px] rounded-full ${
                  isActive ? 'bg-[#14243A] text-white' : 'bg-[#F1F5F9] text-[#475569]'
                }`}
              >
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

// --- States ---
export function LoadingState({ label = tr("Loading records...") }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-14 text-[#758195]">
      <Loader2 className="w-6 h-6 animate-spin text-[#3676B8] mb-2.5" />
      <p className="text-xs font-medium">{label}</p>
    </div>
  );
}

export function EmptyState({
  title = tr("No records found"),
  description,
  action,
}: {
  title?: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
      <div className="w-10 h-10 rounded-full bg-[#F1F5F9] flex items-center justify-center text-[#758195] mb-3">
        <Inbox className="w-5 h-5" />
      </div>
      <p className="text-sm font-semibold text-[#182230]">{title}</p>
      {description && <p className="text-sm text-[#475569] mt-1 max-w-sm">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="p-3.5 rounded-lg bg-[#D94B4B]/8 border border-[#D94B4B]/25 flex items-center justify-between gap-3 text-sm text-[#B91C1C]">
      <div className="flex items-center gap-2.5">
        <AlertCircle className="w-4 h-4 shrink-0" />
        <span className="text-xs font-medium">{message}</span>
      </div>
      {onRetry && (
        <Button size="sm" variant="secondary" onClick={onRetry}>
          {tr("Retry")}
        </Button>
      )}
    </div>
  );
}

// --- DataTable ---
export interface ColumnDef<T> {
  key: string;
  header: string;
  align?: 'left' | 'right' | 'center';
  sortValue?: (row: T) => string | number;
  render: (row: T) => React.ReactNode;
}

export function DataTable<T>({
  rows,
  columns,
  keyExtractor,
  loading = false,
  error = null,
  onRetry,
  searchPlaceholder = tr("Search..."),
  searchValue,
  onSearchChange,
  filterSlot,
  pageSize = 10,
  emptyTitle,
  emptyDescription,
  onRowClick,
}: {
  rows: T[];
  columns: ColumnDef<T>[];
  keyExtractor: (row: T) => string | number;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  searchPlaceholder?: string;
  searchValue?: string;
  onSearchChange?: (val: string) => void;
  filterSlot?: React.ReactNode;
  pageSize?: number;
  emptyTitle?: string;
  emptyDescription?: string;
  onRowClick?: (row: T) => void;
}) {
  const [localSearch, setLocalSearch] = useState('');
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);

  const effectiveSearch = searchValue !== undefined ? searchValue : localSearch;

  const sortedRows = useMemo(() => {
    let list = [...rows];
    if (searchValue === undefined && localSearch.trim()) {
      const q = localSearch.toLowerCase();
      list = list.filter((r) => JSON.stringify(r).toLowerCase().includes(q));
    }
    if (sortKey) {
      const col = columns.find((c) => c.key === sortKey);
      if (col?.sortValue) {
        const getter = col.sortValue;
        list.sort((a, b) => {
          const va = getter(a);
          const vb = getter(b);
          if (va < vb) return sortDir === 'asc' ? -1 : 1;
          if (va > vb) return sortDir === 'asc' ? 1 : -1;
          return 0;
        });
      }
    }
    return list;
  }, [rows, columns, sortKey, sortDir, searchValue, localSearch]);

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRows = sortedRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-lg shadow-card overflow-hidden">
      {(onSearchChange || searchValue === undefined || filterSlot) && (
        <div className="px-3 sm:px-4 py-3 border-b border-[#E2E8F0] flex flex-col md:flex-row md:flex-wrap md:items-center justify-between gap-3 bg-[#F8FAFC]">
          <div className="relative w-full md:w-64 lg:w-72">
            <Search className="w-3.5 h-3.5 text-[#758195] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={effectiveSearch}
              onChange={(e) => {
                setPage(1);
                if (onSearchChange) onSearchChange(e.target.value);
                else setLocalSearch(e.target.value);
              }}
              aria-label={searchPlaceholder}
              placeholder={searchPlaceholder}
              className="w-full min-h-10 pl-8 pr-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-md text-[#182230] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#3676B8]/25 focus:border-[#3676B8]"
            />
          </div>
          {filterSlot && <div className="w-full md:w-auto flex flex-wrap items-center gap-2">{filterSlot}</div>}
        </div>
      )}

      {error ? (
        <div className="p-4">
          <ErrorBanner message={error} onRetry={onRetry} />
        </div>
      ) : loading ? (
        <LoadingState />
      ) : pagedRows.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyDescription} />
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC]">
                  {columns.map((col) => {
                    const alignCls =
                      col.align === 'right'
                        ? 'text-right'
                        : col.align === 'center'
                          ? 'text-center'
                          : 'text-left';
                    return (
                      <th
                        key={col.key}
                        className={`px-4 py-2.5 text-[13px] font-semibold text-[#475569] whitespace-nowrap ${alignCls}`}
                      >
                        {col.sortValue ? (
                          <button
                            type="button"
                            onClick={() => toggleSort(col.key)}
                            className="inline-flex items-center gap-1 min-h-9 py-1 hover:text-[#182230] cursor-pointer"
                          >
                            {col.header}
                            {sortKey === col.key ? (
                              sortDir === 'asc' ? (
                                <ArrowUp className="w-3 h-3" />
                              ) : (
                                <ArrowDown className="w-3 h-3" />
                              )
                            ) : (
                              <ArrowUpDown className="w-3 h-3 opacity-40" />
                            )}
                          </button>
                        ) : (
                          col.header
                        )}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-sm">
                {pagedRows.map((row) => (
                  <tr
                    key={keyExtractor(row)}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={`transition-colors hover:bg-[#F8FAFC] ${
                      onRowClick ? 'cursor-pointer' : ''
                    }`}
                  >
                    {columns.map((col) => {
                      const alignCls =
                        col.align === 'right'
                          ? 'text-right'
                          : col.align === 'center'
                            ? 'text-center'
                            : 'text-left';
                      return (
                        <td
                          key={col.key}
                          className={`px-4 py-3 text-sm text-[#182230] whitespace-nowrap ${alignCls}`}
                        >
                          {col.render(row)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="px-3 sm:px-4 py-2.5 border-t border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-2 text-xs text-[#758195]">
            <span>
              {tr("Showing")} {(safePage - 1) * pageSize + 1}–
              {Math.min(safePage * pageSize, sortedRows.length)} {tr("of")} {sortedRows.length} {tr("records")}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label={tr("Previous page")}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={safePage === 1}
                className="min-h-10 min-w-10 sm:min-h-9 sm:min-w-9 flex items-center justify-center p-2 rounded border border-[#CBD5E1] bg-white disabled:opacity-40 hover:bg-[#F1F5F9] cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              </button>
              <span className="px-2 font-medium text-[#182230] tabular-nums">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                aria-label={tr("Next page")}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage === totalPages}
                className="min-h-10 min-w-10 sm:min-h-9 sm:min-w-9 flex items-center justify-center p-2 rounded border border-[#CBD5E1] bg-white disabled:opacity-40 hover:bg-[#F1F5F9] cursor-pointer"
              >
                <ChevronRight className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
