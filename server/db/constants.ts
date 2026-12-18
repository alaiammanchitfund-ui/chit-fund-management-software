import type { PermissionKey } from '../../shared/types';

export const DEVELOPER_ADMIN_EMAIL = 'akshayahemraj28@gmail.com';
export const CLIENT_ADMIN_EMAIL = 'alaiammanchitfund@gmail.com';

export const SUPER_ADMIN_PERMISSIONS: PermissionKey[] = [
  'customers.view',
  'customers.manage',
  'kyc.view',
  'kyc.verify',
  'fixed_chit.view',
  'fixed_chit.manage',
  'bid_chit.view',
  'bid_chit.manage',
  'bid_chit.auction',
  'payments.view',
  'payments.record',
  'payments.verify',
  'payments.reverse',
  'payouts.manage',
  'receipts.view',
  'reports.view',
  'reports.export',
  'notifications.view',
  'notifications.manage',
  'users.manage',
  'audit.view',
  'settings.manage',
];

export const DEVELOPER_ADMIN_PERMISSIONS: PermissionKey[] = [
  ...SUPER_ADMIN_PERMISSIONS,
  'demo.reset',
];

export const CLIENT_ADMIN_PERMISSIONS: PermissionKey[] = [
  'customers.view',
  'customers.manage',
  'kyc.view',
  'kyc.verify',
  'fixed_chit.view',
  'fixed_chit.manage',
  'bid_chit.view',
  'bid_chit.manage',
  'bid_chit.auction',
  'payments.view',
  'payments.record',
  'payments.verify',
  'payments.reverse',
  'payouts.manage',
  'receipts.view',
  'reports.view',
  'reports.export',
  'notifications.view',
  'notifications.manage',
  'settings.manage',
  'audit.view',
];

export const ADMIN_DEFAULT_PERMISSIONS: PermissionKey[] = [
  'customers.view',
  'customers.manage',
  'kyc.view',
  'kyc.verify',
  'fixed_chit.view',
  'fixed_chit.manage',
  'bid_chit.view',
  'bid_chit.auction',
  'payments.view',
  'payments.record',
  'receipts.view',
  'reports.view',
  'reports.export',
  'notifications.view',
  'notifications.manage',
];
