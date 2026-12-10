import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  variant?: 'light' | 'dark';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  sm: 'h-8 w-8 p-1 rounded-lg',
  md: 'h-10 w-10 p-1 rounded-xl',
  lg: 'h-12 w-12 p-1.5 rounded-2xl',
};

/** Renders the official YatraVerse AI compass-plane logo inside a high-contrast badge. */
export function BrandLogo({ size = 'md', variant = 'light', className = '' }: BrandLogoProps) {
  const surface =
    variant === 'dark'
      ? 'bg-white ring-1 ring-white/20 shadow-sm'
      : 'bg-white ring-1 ring-slate-200/80 shadow-sm';

  return (
    <div
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden ${surface} ${SIZE_CLASSES[size]} ${className}`}
    >
      <img
        src="/logo.png"
        alt="YatraVerse AI logo"
        className="h-full w-full object-contain"
        decoding="async"
      />
    </div>
  );
}
