import { Fragment } from 'react';

/**
 * A headline whose words arrive one after another out of a blur. Screen
 * readers get the sentence once, as plain text; the animated words are
 * presentational. Accent parts get the gradient. The stagger comes from the
 * `.m-w-N` classes in marketing.css (no inline styles under the CSP).
 */
export function AnimatedHeadline({
  parts,
  className = '',
}: {
  parts: { text: string; accent?: boolean }[];
  className?: string;
}) {
  const sentence = parts.map((part) => part.text).join(' ');
  let index = 0;
  return (
    <h1 className={className}>
      <span className="sr-only">{sentence}</span>
      <span aria-hidden="true">
        {parts.map((part) =>
          part.text.split(' ').map((word) => {
            const position = index++;
            return (
              <Fragment key={`${position}-${word}`}>
                <span
                  className={`m-word m-w-${Math.min(position, 14)} ${part.accent ? 'm-gradient' : ''}`}
                >
                  {word}
                </span>{' '}
              </Fragment>
            );
          }),
        )}
      </span>
    </h1>
  );
}
