import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { Button } from '../ui/Button';
import { useAppData } from '../../context/AppDataContext';
import { useToast } from '../../context/ToastContext';
import { adminApi } from '../../api/client';
import type { ReportFilterState } from './reportFilters';
import { filtersToQuery } from './reportFilters';

type Props = {
  filters: ReportFilterState;
  sheets?: string;
};

export const ExportActions: React.FC<Props> = ({ filters, sheets }) => {
  const { courts } = useAppData();
  const { showToast } = useToast();
  const [courtId, setCourtId] = useState('');
  const [loading, setLoading] = useState(false);

  const runDownload = async (path: string, filename: string) => {
    setLoading(true);
    try {
      const extra: Record<string, string> = {};
      if (sheets) extra.sheets = sheets;
      await adminApi.downloadReportExport(path, filtersToQuery(filters, extra), filename);
      showToast({ type: 'success', title: 'Export ready', message: filename });
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Export failed';
      showToast({ type: 'error', title: 'Export failed', message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-wrap gap-2 items-center">
      <Button
        variant="outline"
        size="sm"
        icon={<Download className="w-4 h-4" />}
        loading={loading}
        onClick={() => runDownload('/reports/export/master', 'Master_Report.xlsx')}
      >
        Master workbook
      </Button>
      <select
        className="rounded-lg border border-slate-200 px-2 py-1.5 text-sm"
        value={courtId}
        onChange={e => setCourtId(e.target.value)}
      >
        <option value="">Court export…</option>
        {courts.map(c => (
          <option key={c.courtId} value={c.courtId}>{c.name}</option>
        ))}
      </select>
      <Button
        variant="outline"
        size="sm"
        disabled={!courtId || loading}
        onClick={() => {
          const court = courts.find(c => c.courtId === courtId);
          runDownload(`/reports/export/court/${courtId}`, `${court?.name ?? 'Court'}_Report.xlsx`);
        }}
      >
        Export court
      </Button>
    </div>
  );
};
