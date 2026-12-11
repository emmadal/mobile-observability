import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  retrieveCustomer: vi.fn(),
  listInvoices: vi.fn(),
  listMethods: vi.fn(),
  retrieveMethod: vi.fn(),
}));

vi.mock('@/lib/billing/stripe', () => ({
  getStripe: () => ({
    customers: { retrieve: mocks.retrieveCustomer },
    invoices: { list: mocks.listInvoices },
    paymentMethods: { list: mocks.listMethods, retrieve: mocks.retrieveMethod },
  }),
}));

import { getStripeBillingDetails } from './stripe-read';

function customer(overrides: Record<string, unknown> = {}) {
  return {
    id: 'cus_1',
    object: 'customer',
    deleted: false,
    invoice_settings: {
      default_payment_method: {
        id: 'pm_1',
        object: 'payment_method',
        card: { brand: 'visa', last4: '4242', exp_month: 12, exp_year: 2030 },
      },
    },
    ...overrides,
  };
}

function invoice(overrides: Record<string, unknown>) {
  return {
    id: 'in_1',
    object: 'invoice',
    created: 1_700_000_000,
    total: 2_000,
    currency: 'usd',
    number: 'INV-1',
    status: 'paid',
    invoice_pdf: 'https://stripe.test/in_1.pdf',
    hosted_invoice_url: 'https://stripe.test/in_1',
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.retrieveCustomer.mockResolvedValue(customer());
  mocks.listInvoices.mockResolvedValue({
    data: [
      invoice({ id: 'in_paid' }),
      invoice({
        id: 'in_open',
        status: 'open',
        number: null,
        invoice_pdf: 'https://stripe.test/in_open.pdf',
      }),
      invoice({ id: 'in_draft', status: 'draft' }),
    ],
    has_more: true,
  });
});

describe('getStripeBillingDetails', () => {
  it('maps the default card and only offers PDFs for paid invoices', async () => {
    const details = await getStripeBillingDetails({ customerId: 'cus_1', invoiceLimit: 10 });

    expect(mocks.listInvoices).toHaveBeenCalledWith({ customer: 'cus_1', limit: 10 });
    expect(mocks.retrieveCustomer).toHaveBeenCalledWith('cus_1', {
      expand: ['invoice_settings.default_payment_method'],
    });
    expect(details.paymentMethod).toEqual({
      brand: 'visa',
      last4: '4242',
      expMonth: 12,
      expYear: 2030,
    });
    expect(details.hasMore).toBe(true);
    expect(details.invoices.map((item) => item.id)).toEqual(['in_paid', 'in_open']);
    expect(details.invoices[0]?.pdfUrl).toBe('https://stripe.test/in_1.pdf');
    expect(details.invoices[1]).toMatchObject({ number: null, pdfUrl: null, status: 'open' });
  });

  it('falls back to the first saved card when no default is set', async () => {
    mocks.retrieveCustomer.mockResolvedValue(
      customer({ invoice_settings: { default_payment_method: null } }),
    );
    mocks.listMethods.mockResolvedValue({
      data: [
        {
          id: 'pm_2',
          card: { brand: 'mastercard', last4: '4444', exp_month: 1, exp_year: 2031 },
        },
      ],
    });

    const details = await getStripeBillingDetails({ customerId: 'cus_1', invoiceLimit: 10 });

    expect(mocks.listMethods).toHaveBeenCalledWith({
      customer: 'cus_1',
      type: 'card',
      limit: 1,
    });
    expect(details.paymentMethod).toMatchObject({ brand: 'mastercard', last4: '4444' });
  });

  it('returns no payment method for a deleted customer', async () => {
    mocks.retrieveCustomer.mockResolvedValue({ id: 'cus_1', deleted: true });

    const details = await getStripeBillingDetails({ customerId: 'cus_1', invoiceLimit: 10 });

    expect(details.paymentMethod).toBeNull();
    expect(mocks.listMethods).not.toHaveBeenCalled();
  });
});
