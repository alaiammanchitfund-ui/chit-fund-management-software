import { bidMemberPaymentStatus } from '../shared/bidMemberPayment';
import { groupedCollections } from '../src/components/FixedCollections';
import { monthlyPayments, type ScheduledDue } from '../src/components/CustomerMonthlyPayments';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { matchesPaymentStatus, PaymentStatusFilter, PaymentLabel } from '../src/components/PaymentStatusFilter';

it('shows all three payment choices and clears the active choice on a second click', () => {
  const onChange = vi.fn();
  const view = PaymentStatusFilter({ value: 'UNPAID', onChange });
  const html = renderToStaticMarkup(view);
  expect(html).toContain('Payment Status');
  expect(html.match(/<button/g)).toHaveLength(3);
  expect(html).toContain('>Partially Paid</button>');
  expect(html).toContain('>Paid</button>');
  expect(html).toContain('>Unpaid</button>');
  const buttons = React.Children.toArray(view.props.children).filter(
    (child): child is React.ReactElement<{ onClick: () => void }> =>
      React.isValidElement(child) && child.type === 'button'
  );
  buttons[1].props.onClick();
  expect(onChange).toHaveBeenCalledWith('ALL');
});

it.each(['PENDING', 'OVERDUE', 'PARTIALLY_PAID', 'UNPAID', 'PAID'])('filters %s installments', status => {
  expect(matchesPaymentStatus('ALL', status)).toBe(true);
  expect(matchesPaymentStatus('PAID', status)).toBe(status === 'PAID');
  expect(matchesPaymentStatus('UNPAID', status)).toBe(status !== 'PAID' && status !== 'PARTIALLY_PAID');
  expect(matchesPaymentStatus('PARTIALLY_PAID', status)).toBe(status === 'PARTIALLY_PAID');
});

it('totals all slots across chits by due month even when installment numbers differ', () => {
  const due: ScheduledDue = {
    chit_category: 'FIXED', due_id: 1, membership_id: 1, membership_code: 'F1', group_name: 'A1',
    month_number: 6, due_date: '2026-12-01', installment_paise: 500000, amount_paid_paise: 200000, balance_paise: 300000,
  };
  const result = monthlyPayments([
    due,
    { ...due, due_id: 2, membership_id: 2, membership_code: 'F2', amount_paid_paise: 500000, balance_paise: 0 },
    { ...due, chit_category: 'BID', group_name: 'BID1', membership_code: 'B1', month_number: 2,
      due_date: '2026-12-31', amount_paid_paise: 0, balance_paise: 500000 },
    { ...due, due_id: 3, due_date: '2027-01-01' },
  ], '2026-12');
  expect(result).toMatchObject({ total: 1500000, paid: 700000, remaining: 800000 });
  expect(result.rows.map(d => d.status)).toEqual(['PARTIALLY_PAID', 'PAID', 'UNPAID']);
});

it('combines repeat slots for the same customer only and keeps individual balances', () => {
  const members = [1, 1, 2].map((customer_id, id) => ({ customer_id, id, customer_name: 'Sam' }));
  const due = { month_number: 1, fixed_customer_id: 0, balance_paise: 0, amount_paid_paise: 500000 };
  const groups = groupedCollections(members, [
    due, { ...due, fixed_customer_id: 1, amount_paid_paise: 0, balance_paise: 400000 },
    { ...due, fixed_customer_id: 1, month_number: 2 }, { ...due, fixed_customer_id: 2 },
  ], 1);
  expect(groups).toHaveLength(2);
  expect(groups[0]).toMatchObject({ paid: 500000, balance: 400000, status: 'PARTIALLY_PAID' });
  expect(groups[0].entries.map(e => e.due?.balance_paise)).toEqual([0, 400000]);
  expect(groups[1].status).toBe('PAID');
});

it('shows the full bid membership balance beside Partially Paid until settlement', () => {
  const member = { total_paid_paise: 400000, outstanding_paise: 1465000 };
  const status = bidMemberPaymentStatus(member);
  expect(matchesPaymentStatus('PARTIALLY_PAID', status)).toBe(true);
  const html = renderToStaticMarkup(<PaymentLabel status={status} balance={member.outstanding_paise}/>);
  expect(html).toContain('Partially Paid');
  expect(html).toContain('Remaining \u20b914,650');
  expect(bidMemberPaymentStatus({ ...member, outstanding_paise: 0 })).toBe('PAID');
});
