import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { kycStatusBadge } from '../src/components/kyc/CustomerKycSection';
import { CustomersPage } from '../src/pages/CustomersPage';
import {
  EMPTY_INLINE_CUSTOMER,
  InlineCustomerDetailsSection,
} from '../src/components/InlineCustomerDetailsSection';

vi.mock('../src/context/AuthContext', () => ({
  useAuth: () => ({
    hasPermission: () => true,
  }),
}));

describe('Customer Profile UI & KYC Status Indicators', () => {
  it('renders recognizable status labels for Verified, Pending, Rejected, and Not Submitted KYC badges', () => {
    expect(renderToStaticMarkup(kycStatusBadge('VERIFIED'))).toContain('Verified');
    expect(renderToStaticMarkup(kycStatusBadge('PENDING_VERIFICATION'))).toContain('Pending Verification');
    expect(renderToStaticMarkup(kycStatusBadge('REJECTED'))).toContain('Rejected');
    expect(renderToStaticMarkup(kycStatusBadge('NOT_SUBMITTED'))).toContain('Not Submitted');
  });

  it('renders the simplified customer listing and customer profile loading container cleanly', () => {
    const listingHtml = renderToStaticMarkup(<CustomersPage />);
    expect(listingHtml).toContain('Enroll Customer');
    expect(listingHtml).toContain('Enrolled Customers');
    expect(listingHtml).toContain('All Customers');
    expect(listingHtml).toContain('Search by name, mobile, or customer ID...');

    const profileHtml = renderToStaticMarkup(<CustomersPage initialCustomerId={1} />);
    expect(profileHtml).toContain('Back to Customers');
    expect(profileHtml).toContain('Loading customer profile...');
  });

  it('renders InlineCustomerDetailsSection and existing-customer match confirmation without dropdown', () => {
    const newHtml = renderToStaticMarkup(
      <InlineCustomerDetailsSection
        form={EMPTY_INLINE_CUSTOMER}
        onChange={() => {}}
        selectedExisting={null}
        onSelectExisting={() => {}}
        matches={[]}
        onMatchesChange={() => {}}
      />,
    );
    expect(newHtml).toContain('Customer Details');
    expect(newHtml).toContain('Customer Full Name');
    expect(newHtml).toContain('Mobile Number');
    expect(newHtml).toContain('Residential Address');

    const matchHtml = renderToStaticMarkup(
      <InlineCustomerDetailsSection
        form={{ ...EMPTY_INLINE_CUSTOMER, mobile: '9876500101' }}
        onChange={() => {}}
        selectedExisting={null}
        onSelectExisting={() => {}}
        matches={[
          {
            id: 10,
            customer_code: 'CUS-0010',
            full_name: 'Meera Krishnan',
            mobile: '9876500101',
            alternate_mobile: null,
            email: null,
            address: '15 Anna Nagar East',
            city: 'Chennai',
            state: 'Tamil Nadu',
            status: 'ACTIVE',
            kyc_status: 'NOT_SUBMITTED',
          },
        ]}
        onMatchesChange={() => {}}
      />,
    );
    expect(matchHtml).toContain('This mobile number is already registered.');
    expect(matchHtml).toContain('CUS-0010');
    expect(matchHtml).toContain('Use This Customer Profile');
  });
});
