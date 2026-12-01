import Link from 'next/link';
import { openBillingPortal } from '@/app/actions/billing';
import { Panel, secondaryButtonClass } from '@/components/ui';
import {
  type BillingInvoice,
  type BillingPaymentMethod,
  INVOICE_PAGE_SIZE,
  MAX_INVOICES,
} from './stripe-read';

const day = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

const money = new Map<string, Intl.NumberFormat>();

/** The plan catalog is USD-only, so Stripe's smallest unit is cents. */
function formatMoney(amount: number, currency: string): string {
  const code = currency.toUpperCase();
  let formatter = money.get(code);
  if (!formatter) {
    formatter = new Intl.NumberFormat('en-US', { style: 'currency', currency: code });
    money.set(code, formatter);
  }
  return formatter.format(amount / 100);
}

const BRANDS: Record<string, string> = {
  visa: 'Visa',
  mastercard: 'Mastercard',
  amex: 'Amex',
  discover: 'Discover',
  diners: 'Diners',
  jcb: 'JCB',
  unionpay: 'UnionPay',
  unknown: 'Card',
};

const STATUS: Record<string, { label: string; className: string }> = {
  paid: { label: 'Paid', className: 'text-good' },
  open: { label: 'Open', className: 'text-warning' },
  uncollectible: { label: 'Uncollectible', className: 'text-critical' },
  void: { label: 'Void', className: 'text-ink-3' },
};

function statusOf(status: string) {
  return (
    STATUS[status] ?? {
      label: status.charAt(0).toUpperCase() + status.slice(1),
      className: 'text-ink-2',
    }
  );
}

const invoiceLinkClass =
  'text-sm font-medium text-series underline decoration-series/40 underline-offset-4 transition-colors hover:decoration-series';

/** The card Stripe will charge, with the portal as the way to change it. */
export function PaymentMethodPanel({
  paymentMethod,
}: {
  paymentMethod: BillingPaymentMethod | null;
}) {
  return (
    <Panel title="Payment method" description="The card Stripe charges for this workspace.">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4 pb-5">
        {paymentMethod ? (
          <div className="flex items-center gap-3">
            <span className="inline-flex h-8 min-w-12 items-center justify-center rounded-[5px] bg-raised px-2 text-2xs font-bold tracking-wide text-ink ring-1 ring-line-strong ring-inset">
              {BRANDS[paymentMethod.brand] ?? paymentMethod.brand}
            </span>
            <div>
              <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
                {BRANDS[paymentMethod.brand] ?? 'Card'} •••• {paymentMethod.last4}
                <span className="rounded-full bg-raised px-2 py-0.5 text-2xs font-medium text-ink-2 ring-1 ring-line-strong ring-inset">
                  Default
                </span>
              </p>
              <p className="mt-0.5 text-xs text-ink-3">
                Expires {String(paymentMethod.expMonth).padStart(2, '0')}/{paymentMethod.expYear}
              </p>
            </div>
          </div>
        ) : (
          <p className="text-sm text-ink-2">
            No card on file yet. Add one to start a paid plan; the trial does not charge it.
          </p>
        )}
        <form action={openBillingPortal} className="ml-auto">
          <button type="submit" className={secondaryButtonClass}>
            {paymentMethod ? 'Update' : 'Add payment method'}
          </button>
        </form>
      </div>
    </Panel>
  );
}

/** Invoice history straight from Stripe, with a PDF for completed payments. */
export function InvoicesPanel({
  invoices,
  hasMore,
  shown,
  error = false,
}: {
  invoices: BillingInvoice[];
  hasMore: boolean;
  shown: number;
  error?: boolean;
}) {
  return (
    <Panel
      id="invoices"
      title="Invoices"
      description="Receipts for completed payments. PDFs are issued by Stripe."
    >
      {error ? (
        <p role="status" className="px-5 pt-4 pb-5 text-sm text-ink-2">
          Invoices could not be loaded from Stripe right now. Refresh in a moment to try again.
        </p>
      ) : invoices.length === 0 ? (
        <p className="px-5 pt-4 pb-5 text-sm text-ink-2">
          No invoices yet. The first one appears here after a payment completes.
        </p>
      ) : (
        <>
          <div className="mt-4 hidden border-y border-line bg-raised/40 px-5 py-2 text-2xs font-semibold tracking-wider text-ink-3 uppercase sm:grid sm:grid-cols-[minmax(0,1fr)_6rem_6rem_7.5rem] sm:gap-3">
            <span>Date</span>
            <span>Total</span>
            <span>Status</span>
            <span className="text-right">Actions</span>
          </div>
          <ul className="divide-y divide-line sm:border-t-0">
            {invoices.map((invoice) => (
              <InvoiceRow key={invoice.id} invoice={invoice} />
            ))}
          </ul>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3">
            <p className="text-2xs text-ink-3">
              Showing the {invoices.length} most recent invoice{invoices.length === 1 ? '' : 's'}.
            </p>
            {hasMore && shown < MAX_INVOICES && (
              <Link
                href={`/billing?invoices=${Math.min(shown + INVOICE_PAGE_SIZE, MAX_INVOICES)}#invoices`}
                className={secondaryButtonClass}
              >
                Load more
              </Link>
            )}
            {hasMore && shown >= MAX_INVOICES && (
              <p className="text-2xs text-ink-3">Older invoices are available in Manage billing.</p>
            )}
          </div>
        </>
      )}
    </Panel>
  );
}

function InvoiceRow({ invoice }: { invoice: BillingInvoice }) {
  const status = statusOf(invoice.status);
  return (
    <li className="grid grid-cols-2 items-center gap-x-3 gap-y-1 px-5 py-3 sm:grid-cols-[minmax(0,1fr)_6rem_6rem_7.5rem]">
      <div className="min-w-0">
        <p className="text-sm text-ink">{day.format(invoice.createdAt)}</p>
        <p className="mt-0.5 truncate text-2xs text-ink-3">{invoice.number ?? 'Invoice'}</p>
      </div>
      <p className="text-right text-sm font-medium text-ink tabular sm:text-left">
        {formatMoney(invoice.total, invoice.currency)}
      </p>
      <p className={`text-xs font-medium ${status.className}`}>{status.label}</p>
      <div className="text-right">
        {invoice.pdfUrl ? (
          <a
            href={invoice.pdfUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={invoiceLinkClass}
          >
            Download PDF
          </a>
        ) : invoice.status === 'open' && invoice.hostedUrl ? (
          <a
            href={invoice.hostedUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={invoiceLinkClass}
          >
            Pay invoice
          </a>
        ) : (
          <span className="text-xs text-ink-3">n/a</span>
        )}
      </div>
    </li>
  );
}
