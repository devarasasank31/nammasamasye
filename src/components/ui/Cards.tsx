'use client';

import { ReactNode } from 'react';
import { Badge } from './Buttons';

interface FeatureCardProps {
  icon: ReactNode;
  title: string;
  description: string;
  color?: string;
  dark?: boolean;
  className?: string;
  onClick?: () => void;
  href?: string;
}

export function FeatureCard({ 
  icon, 
  title, 
  description, 
  color, 
  dark = false,
  className = '',
  onClick,
  href
}: FeatureCardProps) {
  const isInteractive = onClick || href;
  
  const content = (
    <article className={`
      card hover ${dark ? 'dark' : ''} ${isInteractive ? 'cursor-pointer' : ''} ${className}
      ${color ? 'relative overflow-hidden' : ''}
    `}
      style={color ? { '--card-accent': color } as React.CSSProperties : undefined}
    >
      {color && (
        <div className="absolute top-0 left-0 w-full h-1" style={{ background: `linear-gradient(90deg, ${color}, transparent)` }} />
      )}
      <div className="flex items-start gap-4">
        <div className={`
          flex-shrink-0 w-12 h-12 rounded-xl flex items-center justify-center
          ${dark ? 'bg-surface-muted/50' : 'bg-surface-muted'}
          ${color ? '' : 'text-text-secondary'}
        `}
          style={color ? { color } : undefined}
        >
          {icon}
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-lg text-text-primary mb-1">{title}</h3>
          <p className="text-text-secondary text-sm leading-relaxed">{description}</p>
        </div>
      </div>
    </article>
  );

  if (href) {
    return <a href={href} className="text-decoration-none">{content}</a>;
  }

  if (onClick) {
    return <div onClick={onClick} role="button" tabIndex={0} className={isInteractive ? 'cursor-pointer' : ''}>{content}</div>;
  }

  return content;
}

interface StatusBadgeProps {
  status: string;
  language?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const statusStyles: Record<string, { light: string; dark: string }> = {
  NEW: { light: 'bg-blue-50 text-blue-700 border-blue-200', dark: 'bg-blue-900/30 text-blue-300 border-blue-700' },
  UNDER_REVIEW: { light: 'bg-yellow-50 text-yellow-700 border-yellow-200', dark: 'bg-yellow-900/30 text-yellow-300 border-yellow-700' },
  MISSING_INFORMATION: { light: 'bg-orange-50 text-orange-700 border-orange-200', dark: 'bg-orange-900/30 text-orange-300 border-orange-700' },
  ON_HOLD: { light: 'bg-purple-50 text-purple-700 border-purple-200', dark: 'bg-purple-900/30 text-purple-300 border-purple-700' },
  PROCEEDING: { light: 'bg-green-50 text-green-700 border-green-200', dark: 'bg-green-900/30 text-green-300 border-green-700' },
  INVALID: { light: 'bg-red-50 text-red-700 border-red-200', dark: 'bg-red-900/30 text-red-300 border-red-700' },
  CLOSED: { light: 'bg-gray-50 text-gray-700 border-gray-200', dark: 'bg-gray-700 text-gray-300 border-gray-600' },
  RESOLVED: { light: 'bg-emerald-50 text-emerald-700 border-emerald-200', dark: 'bg-emerald-900/30 text-emerald-300 border-emerald-700' },
};

const badgeSizeClasses = {
  sm: 'px-2 py-0.5 text-[10px]',
  md: 'px-2.5 py-1 text-xs',
  lg: 'px-3 py-1.5 text-sm',
};

export function StatusBadge({ status, language, size = 'md', className = '' }: StatusBadgeProps) {
  const style = statusStyles[status] || { light: 'bg-gray-50 text-gray-700 border-gray-200', dark: 'bg-gray-700 text-gray-300 border-gray-600' };
  
  const displayStatus = status.replace(/_/g, ' ');

  return (
    <span 
      className={`
        inline-flex items-center gap-1 font-medium rounded-full border
        ${badgeSizeClasses[size]}
        dark:${style.dark} ${style.light}
        ${className}
      `}
    >
      {displayStatus}
    </span>
  );
}

interface PriorityBadgeProps {
  priority: 'P1' | 'P2' | 'P3' | 'P4';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const priorityStyles: Record<string, { light: string; dark: string; label: string }> = {
  P1: { light: 'bg-red-50 text-red-700 border-red-200', dark: 'bg-red-900/30 text-red-300 border-red-700', label: 'P1 - Critical' },
  P2: { light: 'bg-orange-50 text-orange-700 border-orange-200', dark: 'bg-orange-900/30 text-orange-300 border-orange-700', label: 'P2 - High' },
  P3: { light: 'bg-amber-50 text-amber-800 border-amber-200', dark: 'bg-amber-900/30 text-amber-300 border-amber-700', label: 'P3 - Medium' },
  P4: { light: 'bg-gray-50 text-gray-600 border-gray-200', dark: 'bg-gray-700 text-gray-400 border-gray-600', label: 'P4 - Low' },
};

export function PriorityBadge({ priority, size = 'md', className = '' }: PriorityBadgeProps) {
  const style = priorityStyles[priority] || priorityStyles.P4;
  
  return (
    <span className={`
      inline-flex items-center font-bold rounded-full border
      ${badgeSizeClasses[size]}
      dark:${style.dark} ${style.light}
      ${className}
    `}>
      {priority}
    </span>
  );
}

interface IssueCardProps {
  incident: {
    incident_id: string;
    subcategory: string;
    severity?: string;
    status: string;
    created_at: string;
    ward?: string;
    location_area?: string;
    cluster_citizens?: number;
    priority?: string;
    original_text?: string;
    ai_context?: string;
  };
  language: string;
  onClick?: () => void;
  showActions?: boolean;
  onSupport?: () => void;
  onFlag?: () => void;
  supported?: boolean;
  flagged?: boolean;
  supportCount?: number;
  flagCount?: number;
  className?: string;
}

const severityStyles: Record<string, { light: string; dark: string; dot: string }> = {
  life_threatening: { light: 'bg-red-50 text-red-700 border-red-200', dark: 'bg-red-900/30 text-red-300 border-red-700', dot: 'bg-red-500' },
  urgent: { light: 'bg-orange-50 text-orange-700 border-orange-200', dark: 'bg-orange-900/30 text-orange-300 border-orange-700', dot: 'bg-orange-500' },
  serious: { light: 'bg-amber-50 text-amber-800 border-amber-200', dark: 'bg-amber-900/30 text-amber-300 border-amber-700', dot: 'bg-amber-500' },
  moderate: { light: 'bg-yellow-50 text-yellow-800 border-yellow-200', dark: 'bg-yellow-900/30 text-yellow-300 border-yellow-700', dot: 'bg-yellow-500' },
  minor: { light: 'bg-gray-50 text-gray-600 border-gray-200', dark: 'bg-gray-700 text-gray-400 border-gray-600', dot: 'bg-gray-400' },
};

export function IssueCard({ 
  incident, 
  language, 
  onClick, 
  showActions = false,
  onSupport,
  onFlag,
  supported,
  flagged,
  supportCount = 0,
  flagCount = 0,
  className = ''
}: IssueCardProps) {
  const severity = incident.severity || 'moderate';
  const style = severityStyles[severity] || severityStyles.moderate;

  return (
    <article 
      onClick={onClick}
      className={`
        card hover cursor-pointer ${className}
        group
      `}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') onClick(); } : undefined}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-full border ${style.light} dark:${style.dark}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
            <span className="capitalize">{severity.replace('_', ' ')}</span>
          </span>
          <StatusBadge status={incident.status} size="sm" />
        </div>
        <span className="text-[11px] text-text-muted shrink-0 hidden sm:block">
          {new Date(incident.created_at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
        </span>
      </div>

      <p className="mt-2.5 text-sm text-text-primary leading-relaxed whitespace-pre-line line-clamp-3">
        {incident.original_text?.trim() || incident.ai_context?.trim() || 'No description'}
      </p>

      {incident.cluster_citizens && incident.cluster_citizens > 1 && (
        <div className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-primary/80 bg-primary/5 border border-primary/10 rounded-lg px-2 py-1.5">
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
          </svg>
          <span>{incident.cluster_citizens} citizens reported this</span>
        </div>
      )}

      {showActions && (
        <div className="mt-3 flex items-center gap-2">
          <button
            onClick={(e) => { e.stopPropagation(); onSupport?.(); }}
            aria-pressed={supported}
            className={`
              flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg border transition
              ${supported
                ? 'bg-primary/10 border-primary/40 text-primary hover:bg-primary/15'
                : 'bg-surface border-border text-text-secondary hover:border-primary hover:text-primary'
              }
            `}
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
            </svg>
            {supported ? 'Supported' : 'Support'}
            {supportCount > 0 && <span className="font-bold">{supportCount}</span>}
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); onFlag?.(); }}
            aria-pressed={flagged}
            className={`
              flex items-center gap-1.5 text-xs px-3 py-2 rounded-lg border transition
              ${flagged
                ? 'bg-warning-light border-warning/40 text-warning hover:bg-warning-light/80'
                : 'bg-surface border-border text-text-muted hover:border-warning hover:text-warning'
              }
            `}
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
            </svg>
            {flagged ? 'Flagged' : 'Flag'}
            {flagCount > 0 && <span className="font-bold">{flagCount}</span>}
          </button>
        </div>
      )}
    </article>
  );
}