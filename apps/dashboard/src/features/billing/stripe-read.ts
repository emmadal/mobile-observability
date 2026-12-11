import 'server-only';

import type Stripe from 'stripe';
import { getStripe } from '@/lib/billing/stripe';

/** Invoices fetched per "Load more"; Stripe caps a single page at 100. */
export const INVOICE_PAGE_SIZE = 10;
export const MAX_INVOICES = 100;

export interface BillingInvoice {
  id: string;
  number: string | null;
  createdAt: Date;
  /** Smallest currency unit, as Stripe reports it. */
  total: number;
  currency: string;
  status: string;
  /** Stripe's hosted PDF; only offered once the invoice is paid. */
  pdfUrl: string | null;
  /** Stripe's hosted invoice page, used to pay an open invoice. */
  hostedUrl: string | null;
}

export interface BillingPaymentMethod {
  brand: string;
  last4: string;
  expMonth: number;
  expYear: number;
}

export interface StripeBillingDetails {
  invoices: BillingInvoice[];
  hasMore: boolean;
  paymentMethod: BillingPaymentMethod | null;
}

/**
 * Stripe-owned billing details for the workspace: the card on file and the
 * latest invoices. Reads happen at request time, so a payment that completed
 * a moment ago shows up on the next render. The caller passes the customer id
 * from the organization row, never one supplied by the browser.
 */
export async function getStripeBillingDetails({
  customerId,
  invoiceLimit,
}: {
  customerId: string;
  invoiceLimit: number;
}): Promise<StripeBillingDetails> {
  const stripe = getStripe();
  const [customer, invoicePage] = await Promise.all([
    stripe.customers.retrieve(customerId, {
      expand: ['invoice_settings.default_payment_method'],
    }),
    stripe.invoices.list({ customer: customerId, limit: invoiceLimit }),
  ]);

  return {
    // Drafts are not payments yet; every other state is worth showing so an
    // open invoice can be paid and a failed one is visible.
    invoices: invoicePage.data
      .filter((invoice) => invoice.status !== 'draft')
      .map(toBillingInvoice),
    hasMore: invoicePage.has_more,
    paymentMethod: customer.deleted ? null : await defaultCard(stripe, customer),
  };
}

async function defaultCard(
  stripe: Stripe,
  customer: Stripe.Customer,
): Promise<BillingPaymentMethod | null> {
  const configured = customer.invoice_settings.default_payment_method;
  let card =
    typeof configured === 'string'
      ? await stripe.paymentMethods.retrieve(configured)
      : (configured ?? null);
  if (!card) {
    const methods = await stripe.paymentMethods.list({
      customer: customer.id,
      type: 'card',
      limit: 1,
    });
    card = methods.data[0] ?? null;
  }
  if (!card?.card) return null;
  return {
    brand: card.card.brand,
    last4: card.card.last4,
    expMonth: card.card.exp_month,
    expYear: card.card.exp_year,
  };
}

function toBillingInvoice(invoice: Stripe.Invoice): BillingInvoice {
  const paid = invoice.status === 'paid';
  return {
    id: invoice.id,
    number: invoice.number ?? null,
    createdAt: new Date(invoice.created * 1000),
    total: invoice.total,
    currency: invoice.currency,
    status: invoice.status ?? 'draft',
    pdfUrl: paid ? (invoice.invoice_pdf ?? null) : null,
    hostedUrl: invoice.hosted_invoice_url ?? null,
  };
}
