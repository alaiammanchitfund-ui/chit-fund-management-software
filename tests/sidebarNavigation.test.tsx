import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { AppShell, NAV_ITEMS } from '../src/components/layout/AppShell';

vi.mock('../src/context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      fullName: 'Test Admin',
      roleDisplayName: 'Super Admin',
    },
    hasPermission: () => true,
    isDevPreview: false,
    logout: vi.fn(),
  }),
}));

describe('Simplified Sidebar Navigation & Top Bar Notification Bell', () => {
  it('excludes Payments, Auctions, Receipts, Reports, and Notifications from NAV_ITEMS', () => {
    const ids = NAV_ITEMS.map((item) => item.id);
    expect(ids).toEqual(['dashboard', 'customers', 'fixed-chit', 'bid-chit', 'users', 'settings']);
    expect(ids).not.toContain('payments');
    expect(ids).not.toContain('auctions');
    expect(ids).not.toContain('receipts');
    expect(ids).not.toContain('reports');
    expect(ids).not.toContain('notifications');
  });

  it('renders only the 6 primary sidebar items while keeping the top navigation notification bell', () => {
    const html = renderToStaticMarkup(
      <AppShell activeRoute="dashboard" onNavigate={vi.fn()}>
        <div>Main Content</div>
      </AppShell>,
    );

    const asideMatch = html.match(/<aside[\s\S]*?<\/aside>/);
    expect(asideMatch).not.toBeNull();
    const sidebarHtml = asideMatch![0];

    expect(sidebarHtml).toContain('aria-label="Dashboard"');
    expect(sidebarHtml).toContain('aria-label="Customers"');
    expect(sidebarHtml).toContain('aria-label="Fixed Chit"');
    expect(sidebarHtml).toContain('aria-label="Bid Chit"');
    expect(sidebarHtml).toContain('aria-label="Users"');
    expect(sidebarHtml).toContain('aria-label="Settings"');

    expect(sidebarHtml).not.toContain('aria-label="Payments"');
    expect(sidebarHtml).not.toContain('aria-label="Auctions"');
    expect(sidebarHtml).not.toContain('aria-label="Receipts"');
    expect(sidebarHtml).not.toContain('aria-label="Reports"');
    expect(sidebarHtml).not.toContain('aria-label="Notifications"');

    const headerMatch = html.match(/<header[\s\S]*?<\/header>/);
    expect(headerMatch).not.toBeNull();
    expect(headerMatch![0]).toContain('aria-label="Notifications"');
  });
});
