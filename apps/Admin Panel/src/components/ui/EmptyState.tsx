import React from 'react';
import { Inbox } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from './Button';

interface EmptyStateProps {
  title?: string;
  description?: string;
  icon?: React.ReactNode;
  action?: {
    label: string;
    onClick: () => void;
    icon?: React.ReactNode;
  };
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  icon,
  action,
}) => {
  const { t } = useTranslation('common');
  const resolvedTitle = title ?? t('noResults');
  const resolvedDescription = description ?? t('noResultsHint');

  return (
  <div className="flex flex-col items-center justify-center py-16 text-center px-4">
    <div className="w-14 h-14 bg-slate-100 rounded-2xl flex items-center justify-center mb-4">
      {icon || <Inbox className="w-6 h-6 text-slate-400" />}
    </div>
    <h3 className="text-sm font-semibold text-slate-700">{resolvedTitle}</h3>
    <p className="text-sm text-slate-400 mt-1 max-w-xs">{resolvedDescription}</p>
    {action && (
      <Button
        variant="primary"
        size="sm"
        icon={action.icon}
        className="mt-4"
        onClick={action.onClick}
      >
        {action.label}
      </Button>
    )}
  </div>
  );
};
