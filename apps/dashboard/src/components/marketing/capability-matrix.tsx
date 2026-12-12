import { CheckIcon, MinusIcon } from '@/components/icons';
import {
  CAPABILITIES,
  PLATFORMS,
  type PlatformSlug,
  type Support,
} from '@/components/marketing/platforms';

const SUPPORT_LABELS: Record<Support, string> = {
  yes: 'Supported',
  partial: 'Supported with a condition',
  no: 'Not supported',
};

function SupportCell({ support, note }: { support: Support; note?: string }) {
  return (
    <span className="flex flex-col items-start gap-1">
      <span className="inline-flex items-center gap-1.5">
        {support === 'no' ? (
          <MinusIcon className="size-4 text-ink-3" />
        ) : (
          <CheckIcon className={`size-4 ${support === 'yes' ? 'text-good' : 'text-warning'}`} />
        )}
        <span className="sr-only">{SUPPORT_LABELS[support]}</span>
      </span>
      {note && <span className="text-2xs leading-snug text-ink-3">{note}</span>}
    </span>
  );
}

/**
 * What each SDK records, side by side. Pass `only` to show one platform's
 * column (the platform pages).
 */
export function CapabilityMatrix({ only }: { only?: PlatformSlug }) {
  const columns = PLATFORMS.filter((platform) => !only || platform.slug === only);
  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-panel">
      <table className="w-full min-w-[36rem] text-left text-sm">
        <caption className="sr-only">What the SDK records, per platform</caption>
        <thead className="border-b border-line text-xs text-ink-3">
          <tr>
            <th scope="col" className="px-5 py-3 font-medium">
              Capability
            </th>
            {columns.map((platform) => (
              <th key={platform.slug} scope="col" className="px-4 py-3 font-semibold text-ink">
                {platform.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {CAPABILITIES.map((row) => (
            <tr key={row.capability} className="border-b border-line last:border-b-0">
              <th scope="row" className="px-5 py-3 align-top font-normal text-ink-2">
                {row.capability}
              </th>
              {columns.map((platform) => (
                <td key={platform.slug} className="px-4 py-3 align-top">
                  <SupportCell {...row[platform.slug]} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
