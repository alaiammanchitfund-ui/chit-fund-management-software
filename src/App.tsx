import { useLanguage } from '@/lib/language';
import { t as tr } from '@/lib/language';
import React, { useState } from 'react';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { AppShell, type NavRoute } from '@/components/layout/AppShell';
import { LoadingState } from '@/components/ui/Primitives';
import { AuthPage, ChangePasswordGate } from '@/pages/AuthPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { CustomersPage } from '@/pages/CustomersPage';
import { FixedChitPage } from '@/pages/FixedChitPage';
import { BidChitPage } from '@/pages/BidChitPage';
import { SettingsPage, UsersPage } from '@/pages/AdminPages';

function MainApp() {
  const { user, loading } = useAuth();
  const [route, setRoute] = useState<NavRoute>('dashboard');
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(null);
  const [customerInitialTab, setCustomerInitialTab] = useState<'overview' | 'kyc'>('overview');
  const [hasDemoData, setHasDemoData] = useState(false);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F6F9]">
        <LoadingState label={tr("Verifying secure session...")} />
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  if (user.mustChangePassword) {
    return <ChangePasswordGate />;
  }

  const navigate = (next: NavRoute) => {
    setRoute(next);
    if (next !== 'customers') {
      setSelectedCustomerId(null);
      setCustomerInitialTab('overview');
    }
  };

  return (
    <AppShell
      activeRoute={route}
      onNavigate={navigate}
      hasDemoData={hasDemoData}
      onSelectCustomer={(id) => {
        setSelectedCustomerId(id);
        setRoute('customers');
      }}
    >
      {route === 'dashboard' && (
        <DashboardPage
          onNavigate={navigate}
          onOpenCustomerKyc={(customerId) => {
            setSelectedCustomerId(customerId);
            setCustomerInitialTab('kyc');
            setRoute('customers');
          }}
          onDemoStateChange={setHasDemoData}
        />
      )}
      {route === 'customers' && (
        <CustomersPage
          initialCustomerId={selectedCustomerId}
          initialTab={customerInitialTab}
          onClearInitialCustomer={() => {
            setSelectedCustomerId(null);
            setCustomerInitialTab('overview');
          }}
          onNavigateToFixed={() => navigate('fixed-chit')}
          onNavigateToBid={() => navigate('bid-chit')}
        />
      )}
      {route === 'fixed-chit' && <FixedChitPage />}
      {route === 'bid-chit' && <BidChitPage defaultFocus="groups" />}
      {route === 'users' && <UsersPage />}
      {route === 'settings' && <SettingsPage onDemoStateChange={setHasDemoData} />}
    </AppShell>
  );
}

export default function App() {
  useLanguage();
  return (
    <AuthProvider>
      <MainApp />
    </AuthProvider>
  );
}
