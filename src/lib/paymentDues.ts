export interface OpenDueRow {
  chit_category: 'FIXED' | 'BID';
  due_id: number;
  membership_id: number;
  membership_code: string;
  group_name: string;
  series_code: string;
  month_number: number;
  due_date: string;
  installment_paise: number;
  amount_paid_paise: number;
  balance_paise: number;
  status: string;
  awaiting_verification?: number;
  customer_id: number;
  customer_name: string;
  customer_code: string;
  customer_mobile: string;
}

export type DueOption = OpenDueRow & { showMembership: boolean };

export const dueKey = (due: OpenDueRow) => `${due.chit_category}-${due.due_id}`;

export function customerDues(dues: OpenDueRow[], search: string, selections: Record<number, string>) {
  const query = search.trim().toLowerCase();
  const byCustomer = new Map<number, OpenDueRow[]>();
  for (const due of dues) {
    if (query && ![due.customer_name, due.customer_code, due.customer_mobile, due.group_name,
      due.membership_code, due.chit_category, due.due_date, due.status, `Month ${due.month_number}`]
      .some((value) => value?.toLowerCase().includes(query))) continue;
    const list = byCustomer.get(due.customer_id) ?? [];
    list.push(due);
    byCustomer.set(due.customer_id, list);
  }

  const compare = (a: OpenDueRow, b: OpenDueRow) =>
    a.due_date.localeCompare(b.due_date) || a.month_number - b.month_number;
  return Array.from(byCustomer.values(), (list) => {
    const memberships = new Map<string, Set<string>>();
    for (const due of list) {
      const codes = memberships.get(due.group_name) ?? new Set<string>();
      codes.add(due.membership_code);
      memberships.set(due.group_name, codes);
    }
    const options = list.sort(compare).map((due) => ({
      ...due, showMembership: memberships.get(due.group_name)!.size > 1,
    }));
    const selected = options.find((due) => dueKey(due) === selections[due.customer_id]);
    return { ...(selected ?? options[0]), options };
  }).sort((a, b) => compare(a.options[0], b.options[0]));
}
