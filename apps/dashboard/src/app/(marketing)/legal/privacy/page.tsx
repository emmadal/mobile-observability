import { SectionHeading } from '@/components/marketing/bits';

export const metadata = {
  title: 'Privacy',
  description:
    'What Mobile Observability collects, what it redacts on device, where the data lives and how it is deleted.',
};

/** A draft: the final text is the owner's decision (spec Q4). */
export default function PrivacyPage() {
  return (
    <article className="mx-auto w-full max-w-3xl px-5 py-20 sm:px-8">
      <p
        role="status"
        className="rounded-md border border-warning/40 bg-warning/5 px-4 py-2 text-xs font-medium text-ink"
      >
        Draft: placeholder text, not legal advice. Replace before launch.
      </p>
      <div className="mt-10">
        <SectionHeading kicker="Legal" title="Privacy" />
      </div>
      <div className="mt-8 flex flex-col gap-6 text-sm text-ink-2">
        <Section title="What the SDK collects">
          Crashes and caught errors with stack traces and breadcrumbs; screen navigation and cold
          launch timings; network request metadata (status, method, path, timing, duration); log
          events you call explicitly; and session attributes you configure, such as a segment or
          plan.
        </Section>
        <Section title="What is redacted on device">
          Values that look like passwords, one-time codes, tokens or card numbers are removed on the
          device before anything is sent. A phone number is sent only if your app provides one.
          Request bodies and full URLs are captured only when you enable them, and every upload is
          size-limited.
        </Section>
        <Section title="Where the data lives">
          On the cloud, in storage we operate for the service, separated by workspace. The dashboard
          also stores the accounts of the people in your workspace, and nothing else about them.
        </Section>
        <Section title="How long we keep it">
          You choose the retention period per project (7 to 90 days on the cloud plans). Older
          telemetry is deleted automatically. Deleting a project deletes its telemetry.
        </Section>
        <Section title="Your rights">
          You can request a copy or deletion of a workspace&apos;s data at any time; as the
          workspace owner you can also delete it yourself. End users who want their data erased
          should contact the app maker who sent it. That is you, and the tools above are how you
          honour the request.
        </Section>
        <Section title="Who processes the data">
          The cloud relies on a small number of service providers for hosting, email delivery and
          payments. None of them receive telemetry content beyond what is needed to run the service.
        </Section>
        <Section title="Contact">
          Privacy questions: use the support address on the Pricing page or the contact in the
          Terms.
        </Section>
      </div>
    </article>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-lg font-semibold text-ink">{title}</h2>
      <p className="mt-2">{children}</p>
    </section>
  );
}
