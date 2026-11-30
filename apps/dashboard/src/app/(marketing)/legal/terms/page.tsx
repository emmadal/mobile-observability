import { SectionHeading } from '@/components/marketing/bits';

export const metadata = {
  title: 'Terms of Service',
  description: 'The terms that govern your use of Mobile Observability.',
};

/** A draft: the final text is the owner's decision (spec Q4). */
export default function TermsPage() {
  return (
    <article className="mx-auto w-full max-w-3xl px-5 py-16 sm:px-8">
      <p
        role="status"
        className="rounded-md border border-warning/40 bg-warning/5 px-4 py-2 text-xs font-medium text-ink"
      >
        DRAFT — placeholder text, not legal advice. Replace before launch.
      </p>
      <div className="mt-10">
        <SectionHeading kicker="Legal" title="Terms of Service" />
      </div>
      <div className="mt-8 flex flex-col gap-6 text-sm text-ink-2">
        <Section n="1" title="The service">
          Mobile Observability is a telemetry service for mobile applications. It collects errors,
          crashes, performance timings and network metadata from apps you connect, and shows them to
          you on a dashboard. The service is offered self-hosted (you run it) or as a cloud
          subscription (we run it).
        </Section>
        <Section n="2" title="Your data">
          You own the telemetry you send. On the cloud, you grant us a limited licence to store and
          display it for you. On self-hosted deployments, the data never leaves your infrastructure.
          You choose the retention period; when it passes, the data is deleted.
        </Section>
        <Section n="3" title="Acceptable use">
          Do not use the service to collect data from people who have not been told, or to send
          content that is unlawful. You are responsible for the lawfulness of the telemetry your
          apps send, including having a lawful basis for any personal data (Article 6 GDPR where
          applicable).
        </Section>
        <Section n="4" title="Plans and payment">
          Paid plans renew monthly until cancelled and are billed through Stripe. Plans start with a
          trial; you will not be charged during it. You can downgrade at any time; the change takes
          effect at the end of the billing period.
        </Section>
        <Section n="5" title="Availability">
          The service is offered as-is. We aim for reliability but do not promise uninterrupted
          operation; the self-hosted edition exists so that nothing critical depends on us.
        </Section>
        <Section n="6" title="Liability">
          To the extent permitted by law, our liability to you is limited to the amounts you paid in
          the twelve months before the claim.
        </Section>
        <Section n="7" title="Contact">
          Questions about these terms: see the Privacy page for how to reach us.
        </Section>
      </div>
    </article>
  );
}

function Section({ n, title, children }: { n: string; title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-base font-semibold text-ink">
        {n}. {title}
      </h2>
      <p className="mt-2">{children}</p>
    </section>
  );
}
