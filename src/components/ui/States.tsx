'use client';

import { ReactNode } from 'react';
import { AlertCircle, CheckCircle, XCircle, Loader2, Search, FileText, MessageSquare, MapPin, WifiOff, Shield } from 'lucide-react';

interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
  variant?: 'default' | 'illustrated';
}

const emptyStateIcons: Record<string, ReactNode> = {
  default: <FileText size={64} className="text-border-strong" />,
  search: <Search size={64} className="text-border-strong" />,
  chat: <MessageSquare size={64} className="text-border-strong" />,
  map: <MapPin size={64} className="text-border-strong" />,
  offline: <WifiOff size={64} className="text-border-strong" />,
  safety: <Shield size={64} className="text-border-strong" />,
};

export function EmptyState({ 
  icon, 
  title, 
  description, 
  action, 
  className = '',
  variant = 'default'
}: EmptyStateProps) {
  return (
    <div className={`text-center py-12 ${className}`}>
      <div className="empty-state-icon mx-auto mb-4">
        {icon || emptyStateIcons.default}
      </div>
      <h3 className="empty-state-title font-semibold text-lg mb-2">{title}</h3>
      {description && <p className="empty-state-desc text-sm text-text-secondary max-w-xs mx-auto mb-6">{description}</p>}
      {action && <div className="flex justify-center">{action}</div>}
    </div>
  );
}

export function LoadingState({ 
  message, 
  className = '',
  size = 'md',
  overlay = false 
}: { 
  message?: string; 
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  overlay?: boolean;
}) {
  const spinnerSizes = {
    sm: 'w-4 h-4',
    md: 'w-8 h-8',
    lg: 'w-12 h-12',
  };

  const content = (
    <div className="flex flex-col items-center gap-3">
      <Loader2 className={`${spinnerSizes[size]} text-primary animate-spin`} />
      {message && <p className="text-sm text-text-secondary">{message}</p>}
    </div>
  );

  if (overlay) {
    return (
      <div className={`fixed inset-0 z-50 flex items-center justify-center ${className}`}>
        <div className="bg-surface/95 backdrop-blur-sm rounded-2xl p-6 shadow-xl">
          {content}
        </div>
      </div>
    );
  }

  return <div className={`flex items-center justify-center py-12 ${className}`}>{content}</div>;
}

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
  variant?: 'default' | 'inline' | 'page';
}

export function ErrorState({ 
  title, 
  message, 
  onRetry, 
  retryLabel = 'Try Again',
  className = '',
  variant = 'default'
}: ErrorStateProps) {
  const variants = {
    default: 'bg-danger-light border border-danger/30 rounded-2xl p-6',
    inline: 'bg-danger-light border border-danger/30 rounded-xl p-4',
    page: 'bg-surface border border-border rounded-2xl p-8 text-center',
  };

  return (
    <div className={`${variants[variant]} ${className}`}>
      <div className="flex items-start gap-3">
        <XCircle className="text-danger flex-shrink-0 mt-0.5" size={24} />
        <div className="flex-1 text-left">
          {title && <h4 className="font-semibold text-danger mb-1">{title}</h4>}
          <p className="text-text-secondary text-sm">{message}</p>
          {onRetry && (
            <button
              onClick={onRetry}
              className="mt-3 px-4 py-2 rounded-lg bg-danger text-white text-sm font-medium hover:bg-danger-dark transition"
            >
              {retryLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

interface SuccessStateProps {
  title: string;
  message?: string;
  action?: ReactNode;
  className?: string;
}

export function SuccessState({ title, message, action, className = '' }: SuccessStateProps) {
  return (
    <div className={`bg-success-light border border-success/30 rounded-2xl p-6 text-center ${className}`}>
      <CheckCircle className="text-success mx-auto mb-3" size={48} />
      <h3 className="font-semibold text-lg text-success mb-2">{title}</h3>
      {message && <p className="text-text-secondary text-sm mb-4">{message}</p>}
      {action && <div className="flex justify-center">{action}</div>}
    </div>
  );
}

interface SkeletonProps {
  variant?: 'text' | 'circular' | 'rectangular' | 'card';
  width?: string | number;
  height?: string | number;
  className?: string;
  lines?: number;
}

export function Skeleton({ 
  variant = 'text', 
  width = '100%', 
  height, 
  className = '',
  lines = 1
}: SkeletonProps) {
  if (variant === 'text') {
    return (
      <div className={className} style={{ width }}>
        {Array.from({ length: lines }).map((_, i) => (
          <div
            key={i}
            className="animate-shimmer h-4 rounded mb-2"
            style={{ 
              width: i === lines - 1 && lines > 1 ? '60%' : '100%',
              height: typeof height === 'number' ? `${height}px` : height
            }}
          />
        ))}
      </div>
    );
  }

  if (variant === 'circular') {
    return (
      <div 
        className={`animate-shimmer rounded-full ${className}`}
        style={{ width, height: height || width, borderRadius: '50%' }}
      />
    );
  }

  if (variant === 'rectangular') {
    return (
      <div 
        className={`animate-shimmer rounded-xl ${className}`}
        style={{ width, height: height || '120px' }}
      />
    );
  }

  if (variant === 'card') {
    return (
      <div className={`bg-surface border border-border rounded-2xl p-5 space-y-4 ${className}`}>
        <div className="flex items-center justify-between">
          <div className="animate-shimmer h-5 w-32 rounded" />
          <div className="animate-shimmer h-5 w-20 rounded" />
        </div>
        <div className="animate-shimmer h-4 w-3/4 rounded" />
        <div className="animate-shimmer h-4 w-1/2 rounded" />
        <div className="flex gap-2">
          <div className="animate-shimmer h-8 w-20 rounded-full" />
          <div className="animate-shimmer h-8 w-24 rounded-full" />
        </div>
      </div>
    );
  }

  return null;
}