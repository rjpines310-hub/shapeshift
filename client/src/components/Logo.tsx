interface Props {
  /** Kept for API compatibility: the ShapeShift mark already contains the wordmark, so every variant renders the same artwork. */
  variant?: 'full' | 'stacked' | 'mark';
  /** Background the logo sits on: dark surfaces swap the navy lettering for cream. */
  on?: 'light' | 'dark';
  /** Stacked lockup only: show a tagline under the logo. */
  tagline?: boolean;
  className?: string;
}

/**
 * ShapeShift Fitness Hub logo. Size it by height only (e.g. className="h-10")
 * and the width follows the artwork's proportions.
 */
export default function Logo({ variant = 'full', on = 'light', tagline = false, className = 'h-10' }: Props) {
  const src = on === 'dark' ? '/logo-mark-dark.png' : '/logo-mark.png';

  if (variant === 'stacked' && tagline) {
    return (
      <div className={`${className} flex w-auto shrink-0 flex-col items-start select-none`}>
        <img src={src} alt="ShapeShift Fitness Hub" className="min-h-0 w-auto flex-1" draggable={false} />
        <p className={`mt-2 font-display text-sm font-semibold tracking-[0.2em] ${on === 'dark' ? 'text-white/70' : 'text-muted'}`}>
          STRENGTH · CONDITIONING · COMMUNITY
        </p>
      </div>
    );
  }

  return <img src={src} alt="ShapeShift Fitness Hub" className={`${className} w-auto shrink-0 select-none`} draggable={false} />;
}
