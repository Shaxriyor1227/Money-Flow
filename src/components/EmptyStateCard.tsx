import React from 'react';

interface EmptyStateCardProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  primaryAction?: {
    label: string;
    onClick: () => void;
    icon?: React.ReactNode;
  };
  secondaryAction?: {
    label: string;
    onClick: () => void;
    icon?: React.ReactNode;
  };
  dotted?: boolean;
  className?: string;
}

export const EmptyStateCard: React.FC<EmptyStateCardProps> = ({
  icon,
  title,
  description,
  primaryAction,
  secondaryAction,
  dotted = false,
  className = '',
}) => {
  return (
    <div
      className={`mf-card ${
        dotted ? 'bg-dotted-editorial' : ''
      } px-6 py-10 sm:py-12 text-center flex flex-col items-center justify-center ${className}`}
    >
      <div className="w-12 h-12 rounded-2xl bg-[var(--mf-sage-soft)] text-[var(--mf-sage-deep)] flex items-center justify-center mb-4 border border-[var(--mf-border)]">
        {icon}
      </div>
      <h3 className="font-serif-display text-2xl sm:text-[26px] font-semibold text-[var(--mf-text)] tracking-tight leading-snug max-w-md [text-wrap:balance]">
        {title}
      </h3>
      <p className="text-sm text-[var(--mf-muted)] mt-1.5 max-w-md leading-relaxed">
        {description}
      </p>
      {(primaryAction || secondaryAction) && (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          {primaryAction && (
            <button
              type="button"
              onClick={primaryAction.onClick}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[var(--mf-sage)] hover:bg-[var(--mf-sage-deep)] text-xs font-semibold text-white dark:text-[#171B18] transition-colors whitespace-nowrap"
            >
              {primaryAction.icon}
              <span>{primaryAction.label}</span>
            </button>
          )}
          {secondaryAction && (
            <button
              type="button"
              onClick={secondaryAction.onClick}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[var(--mf-border)] bg-[var(--mf-card)] hover:bg-[var(--mf-secondary)] text-xs font-semibold text-[var(--mf-text)] transition-colors whitespace-nowrap"
            >
              {secondaryAction.icon}
              <span>{secondaryAction.label}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
