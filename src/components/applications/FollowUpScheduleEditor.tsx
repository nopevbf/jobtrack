import React, { useState } from 'react';
import { Check, Loader2, Trash2, X, AlertCircle, Info } from 'lucide-react';
import { DateInput } from '../common/DateInput';
import { getTodayLocalIsoDate, cn } from '../../lib/utils';
import {
  addDaysToLocalIsoDate,
  validateFollowUpRescheduleDate,
} from '../../lib/applications';

interface FollowUpScheduleEditorProps {
  currentDate: string | null | undefined;
  onSave: (nextDate: string | null) => Promise<void>;
  onCancel: () => void;
  todayIsoDate?: string;
  isTerminalStatus?: boolean;
  compact?: boolean;
}

export const FollowUpScheduleEditor: React.FC<FollowUpScheduleEditorProps> = ({
  currentDate,
  onSave,
  onCancel,
  todayIsoDate,
  isTerminalStatus = false,
  compact = false,
}) => {
  const todayIso = todayIsoDate ?? getTodayLocalIsoDate();
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    currentDate ? String(currentDate).trim().slice(0, 10) : ''
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const presets = [
    { label: 'Besok', value: addDaysToLocalIsoDate(todayIso, 1) },
    { label: '+3 Hari', value: addDaysToLocalIsoDate(todayIso, 3) },
    { label: '+7 Hari', value: addDaysToLocalIsoDate(todayIso, 7) },
  ];

  const runSave = async (nextDate: string | null, fallbackError: string) => {
    setErrorMessage(null);
    setIsSaving(true);
    try {
      await onSave(nextDate);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : fallbackError);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSave = async () => {
    const validation = validateFollowUpRescheduleDate(selectedDate, todayIso);
    if (!validation.valid || !validation.normalizedDate) {
      setErrorMessage(validation.error || 'Tanggal follow-up tidak valid.');
      return;
    }

    await runSave(validation.normalizedDate, 'Gagal menyimpan jadwal follow-up.');
  };

  const handleClear = async () => {
    await runSave(null, 'Gagal menghapus jadwal follow-up.');
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={cn(
        'rounded-xl border border-border/80 bg-muted/30 p-3 space-y-2.5',
        compact && 'mt-2.5 bg-background/90'
      )}
    >
      <DateInput
        value={selectedDate}
        min={todayIso}
        onChange={(iso) => {
          setSelectedDate(iso);
          if (errorMessage) setErrorMessage(null);
        }}
        disabled={isSaving}
        placeholder="DD/MM/YYYY"
      />

      {/* Preset cepat dihitung dari hari ini lokal */}
      <div className="flex flex-wrap items-center gap-1.5">
        {presets.map((preset) => (
          <button
            key={preset.label}
            type="button"
            disabled={isSaving}
            onClick={() => {
              setSelectedDate(preset.value);
              setErrorMessage(null);
            }}
            className={cn(
              'rounded-lg border px-2 py-1 text-[11px] font-medium transition disabled:opacity-50',
              selectedDate === preset.value
                ? 'border-brand-500 bg-brand-500/10 text-brand-600 font-semibold'
                : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground'
            )}
          >
            {preset.label}
          </button>
        ))}
      </div>

      {isTerminalStatus && (
        <div className="flex items-start gap-1.5 rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-700 dark:text-amber-300">
          <Info className="h-3.5 w-3.5 shrink-0 mt-0.5" />
          <span>
            Status lamaran sudah selesai — jadwal ini tidak akan muncul di Follow-up Reminders.
          </span>
        </div>
      )}

      {errorMessage && (
        <div className="flex items-start gap-1.5 rounded-lg bg-destructive/10 px-2.5 py-1.5 text-[11px] text-destructive font-medium">
          <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        {currentDate ? (
          <button
            type="button"
            disabled={isSaving}
            onClick={handleClear}
            className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-destructive hover:bg-destructive/10 disabled:opacity-50 transition"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Hapus Jadwal</span>
          </button>
        ) : (
          <span />
        )}

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={isSaving}
            onClick={onCancel}
            className="flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1 text-[11px] font-medium text-muted-foreground hover:bg-muted disabled:opacity-50 transition"
          >
            <X className="h-3 w-3" />
            <span>Batal</span>
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={handleSave}
            className="flex items-center gap-1 rounded-lg bg-brand-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-brand-700 disabled:opacity-50 transition"
          >
            {isSaving ? (
              <>
                <Loader2 className="h-3 w-3 animate-spin" />
                <span>Menyimpan...</span>
              </>
            ) : (
              <>
                <Check className="h-3 w-3" />
                <span>Simpan</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
