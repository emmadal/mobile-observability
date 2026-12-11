import { signInWithProvider } from '@/app/actions/auth';
import { ProviderMark } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { enabledSocialProviders, type SocialProviderId } from '@/lib/auth/server';

const LABELS: Record<SocialProviderId, string> = { google: 'Google', github: 'GitHub' };

/**
 * "Continue with Google / GitHub", one small form per configured provider
 * (server action; works without JavaScript). Renders nothing when none is
 * configured.
 */
export function SocialButtons({ next, plan }: { next?: string; plan?: string }) {
  const providers = enabledSocialProviders();
  if (providers.length === 0) return null;
  return (
    <div className="mb-6">
      <div className="flex flex-col gap-2.5">
        {providers.map((provider) => (
          <form key={provider} action={signInWithProvider}>
            <input type="hidden" name="provider" value={provider} />
            {next ? <input type="hidden" name="next" value={next} /> : null}
            {plan ? <input type="hidden" name="plan" value={plan} /> : null}
            <Button
              type="submit"
              variant="outline"
              className="h-10 w-full gap-2.5 bg-panel text-[0.9375rem] font-medium text-ink dark:bg-panel dark:hover:bg-panel"
            >
              <ProviderMark provider={provider} />
              Continue with {LABELS[provider]}
            </Button>
          </form>
        ))}
      </div>
      <div className="mt-6 flex items-center gap-3 text-xs text-ink-3">
        <span className="h-px flex-1 bg-line" />
        or with email
        <span className="h-px flex-1 bg-line" />
      </div>
    </div>
  );
}
