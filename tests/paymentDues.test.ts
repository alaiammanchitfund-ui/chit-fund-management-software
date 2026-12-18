import { describe, expect, it } from 'vitest';
import { customerDues, type OpenDueRow } from '@/lib/paymentDues';

const fixed: OpenDueRow = {
  customer_id: 1, customer_code: 'C1', customer_name: 'Test', customer_mobile: '1234567890',
  chit_category: 'FIXED', group_name: 'Alpha', membership_id: 1, membership_code: 'M1',
  series_code: 'A', due_id: 1, month_number: 3, due_date: '2026-03-10',
  installment_paise: 50000, amount_paid_paise: 20000, balance_paise: 30000, status: 'PARTIALLY_PAID',
};
const bid = { ...fixed, chit_category: 'BID' as const, group_name: 'Beta', due_date: '2026-02-01' };

describe('Payment customer rows', () => {
  it('shows the earliest due per customer and separates namesakes', () => {
    const rows = customerDues([fixed, bid, { ...fixed, customer_id: 2, due_id: 3 }], '', {});
    expect(rows).toHaveLength(2);
    expect(rows[0].chit_category).toBe('BID');
    expect(rows[0].options).toHaveLength(2);
  });

  it('selects the correct balance for matching fixed and bid IDs and falls back after settlement', () => {
    const selected = { 1: 'FIXED-1' };
    expect(customerDues([fixed, bid], '', selected)[0]).toMatchObject(fixed);
    expect(customerDues([bid], '', selected)[0]).toMatchObject(bid);
  });

  it('filters before grouping and retains phone search', () => {
    expect(customerDues([fixed, bid], 'alpha', {})[0]).toMatchObject(fixed);
    expect(customerDues([fixed, bid], '7890', {})).toHaveLength(1);
    expect(customerDues([fixed], 'Beta', {})).toHaveLength(0);
  });

  it('shows membership codes only when needed to distinguish slots', () => {
    const other = { ...fixed, membership_code: 'M2', due_id: 2 };
    expect(customerDues([fixed, other], '', {})[0].showMembership).toBe(true);
    expect(customerDues([fixed], '', {})[0].showMembership).toBe(false);
  });
});
