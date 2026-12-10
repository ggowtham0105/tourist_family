import React from 'react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...props
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-55 focus:outline-none focus:ring-2 focus:ring-[#153D32]/35';
  const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
    primary: 'bg-[#153D32] text-white hover:bg-[#102C25] shadow-sm hover:shadow',
    secondary: 'bg-[#D5A65B] text-[#102C25] font-semibold hover:bg-[#c79545] shadow-sm',
    outline: 'border border-[#E8E6DF] bg-white text-[#222B29] hover:border-[#153D32] hover:text-[#153D32]',
    ghost: 'text-[#222B29] hover:bg-[#153D32]/6',
    danger: 'bg-rose-600 text-white hover:bg-rose-700',
  };
  const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2.5 text-sm',
    lg: 'px-6 py-3 text-base',
  };

  return (
    <button className={`${base} ${variants[variant]} ${sizes[size]} ${className}`} {...props}>
      {children}
    </button>
  );
}

export function Card({
  className = '',
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`rounded-2xl border border-[#E8E6DF] bg-white shadow-[0_4px_20px_rgba(16,44,37,0.04)] ${className}`}>
      {children}
    </div>
  );
}

export function Badge({
  tone = 'navy',
  children,
  className = '',
}: {
  tone?: 'navy' | 'ocean' | 'teal' | 'forest' | 'gold' | 'amber' | 'rose' | 'slate';
  children: React.ReactNode;
  className?: string;
}) {
  const tones = {
    navy: 'bg-[#102C25]/10 text-[#102C25]',
    forest: 'bg-[#153D32]/12 text-[#153D32]',
    ocean: 'bg-[#153D32]/10 text-[#153D32]',
    teal: 'bg-[#D5A65B]/20 text-[#865f1d]',
    gold: 'bg-[#D5A65B]/20 text-[#7d5819]',
    amber: 'bg-amber-100 text-amber-800',
    rose: 'bg-rose-100 text-rose-800',
    slate: 'bg-[#F7F5EF] text-[#222B29] border border-[#E8E6DF]',
  };
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${tones[tone]} ${className}`}>
      {children}
    </span>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  subtitle,
  action,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#D5A65B]">{eyebrow}</span>
        <h2 className="heading-section mt-1 font-bold text-[#102C25]">{title}</h2>
        {subtitle && <p className="mt-1.5 max-w-2xl text-sm text-[#777F79]">{subtitle}</p>}
      </div>
      {action && <div>{action}</div>}
    </div>
  );
}

export function Skeleton({ className = 'h-6 w-full' }: { className?: string }) {
  return <div className={`animate-pulse rounded-xl bg-[#E8E6DF] ${className}`} />;
}

export function CardGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: count }).map((_, i) => (
        <Card key={i} className="overflow-hidden p-4">
          <Skeleton className="mb-4 h-44 w-full" />
          <Skeleton className="mb-2 h-5 w-2/3" />
          <Skeleton className="mb-3 h-4 w-full" />
          <Skeleton className="h-4 w-1/2" />
        </Card>
      ))}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#E8E6DF] bg-white/90 px-6 py-12 text-center">
      {icon && <div className="mb-3 rounded-full bg-[#153D32]/10 p-3 text-[#153D32]">{icon}</div>}
      <h3 className="font-editorial text-xl font-bold text-[#102C25]">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-[#777F79]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
      <span>{message}</span>
      {onRetry && (
        <Button size="sm" variant="outline" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#102C25]/65 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-lg rounded-2xl border border-[#E8E6DF] bg-white p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between border-b border-[#E8E6DF] pb-3">
          <h3 className="font-editorial text-lg font-bold text-[#102C25]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[#777F79] hover:bg-[#F7F5EF] hover:text-[#222B29]"
            aria-label="Close modal"
          >
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
