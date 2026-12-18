// Membership totals cover all installments already issued for this group.
export function bidMemberPaymentStatus(member: {
  total_paid_paise: number;
  outstanding_paise: number;
  paid_installments?: number;
}): 'PAID' | 'UNPAID' | 'PARTIALLY_PAID' {
  if (member.outstanding_paise > 0) {
    return member.total_paid_paise > 0 ? 'PARTIALLY_PAID' : 'UNPAID';
  }
  return member.total_paid_paise > 0 || (member.paid_installments ?? 0) > 0 ? 'PAID' : 'UNPAID';
}
