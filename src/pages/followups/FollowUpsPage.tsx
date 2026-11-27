import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApplications, useUpdateApplication } from '../../hooks/useApplications';
import {
  AlertCircle,
  Clock,
  Calendar,
  ChevronRight,
} from 'lucide-react';
import { formatDate, getTodayLocalIsoDate, cn } from '../../lib/utils';
import { partitionFollowUpApplications } from '../../lib/applications';
import { FollowUpScheduleEditor } from '../../components/applications/FollowUpScheduleEditor';
import type { Database } from '../../types/database.types';

type JobApplicationRow = Database['public']['Tables']['job_applications']['Row'];

export const FollowUpsPage: React.FC = () => {
  const navigate = useNavigate();
  const { data: applications } = useApplications();
  const updateMutation = useUpdateApplication();
  const [editingAppId, setEditingAppId] = useState<string | null>(null);

  const allApps = applications || [];
  const todayStr = getTodayLocalIsoDate();
  const { overdue, dueToday, upcoming } = partitionFollowUpApplications(allApps, todayStr);

  const handleSaveFollowUp = async (appId: string, nextDate: string | null) => {
    await updateMutation.mutateAsync({
      id: appId,
      values: { follow_up_date: nextDate },
    });
    setEditingAppId(null);
  };

  const renderFollowUpCard = (
    app: JobApplicationRow,
    variant: 'overdue' | 'today' | 'upcoming'
  ) => {
    const isEditing = editingAppId === app.id;
    const cardBorder =
      variant === 'overdue'
        ? 'border-rose-200/80 dark:border-rose-800/40 bg-card shadow-sm hover:shadow-md'
        : variant === 'today'
        ? 'border-amber-200/80 dark:border-amber-800/40 bg-card shadow-sm hover:shadow-md'
        : 'border-border/80 bg-background/50 hover:border-brand-500/50 hover:shadow-sm';

    const badge =
      variant === 'overdue' ? (
        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300 shrink-0">
          Lewat {formatDate(app.follow_up_date)}
        </span>
      ) : variant === 'today' ? (
        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 shrink-0">
          Hari Ini
        </span>
      ) : (
        <span className="text-[10px] font-semibold text-brand-600 shrink-0">
          {formatDate(app.follow_up_date)}
        </span>
      );

    return (
      <div
        key={app.id}
        onClick={() => navigate(`/applications/${app.id}`)}
        className={cn('cursor-pointer rounded-xl border p-3.5 transition', cardBorder)}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-foreground truncate">{app.company_name}</span>
          {badge}
        </div>
        <p className="text-xs text-muted-foreground mt-1 truncate">{app.job_position}</p>

        <div className="mt-3 flex items-center justify-between gap-2 text-[11px] text-muted-foreground pt-2 border-t border-border/60">
          <span className="truncate">Status: {app.status}</span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setEditingAppId(isEditing ? null : app.id);
              }}
              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold text-brand-600 hover:bg-brand-500/10 transition"
            >
              <Calendar className="h-3 w-3" />
              <span>{isEditing ? 'Tutup' : 'Atur Ulang'}</span>
            </button>
            <span className="text-brand-600 font-semibold flex items-center gap-0.5">
              Rincian <ChevronRight className="h-3 w-3" />
            </span>
          </div>
        </div>

        {isEditing && (
          <FollowUpScheduleEditor
            compact
            todayIsoDate={todayStr}
            currentDate={app.follow_up_date}
            onSave={(nextDate) => handleSaveFollowUp(app.id, nextDate)}
            onCancel={() => setEditingAppId(null)}
          />
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Follow-up Reminders
        </h1>
        <p className="mt-1 text-xs sm:text-sm text-muted-foreground">
          Jangan biarkan lamaran Anda menggantung tanpa kabar. Pantau dan atur ulang jadwal tindak lanjut dengan HR/Recruiter.
        </p>
      </div>

      {/* Overdue Section */}
      {overdue.length > 0 && (
        <div className="rounded-2xl border border-rose-300/60 dark:border-rose-900/40 bg-rose-50/50 dark:bg-rose-950/20 p-5 shadow-sm">
          <div className="flex items-center gap-2 mb-3">
            <AlertCircle className="h-5 w-5 text-rose-600" />
            <h2 className="text-sm font-bold text-rose-900 dark:text-rose-200">
              Jatuh Tempo (Perlu Segera Ditindaklanjuti) ({overdue.length})
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {overdue.map((app) => renderFollowUpCard(app, 'overdue'))}
          </div>
        </div>
      )}

      {/* Due Today */}
      <div className="rounded-2xl border border-amber-300/60 dark:border-amber-900/40 bg-amber-50/40 dark:bg-amber-950/20 p-5 shadow-sm">
        <div className="flex items-center gap-2 mb-3">
          <Clock className="h-5 w-5 text-amber-600" />
          <h2 className="text-sm font-bold text-amber-900 dark:text-amber-200">
            Jadwal Follow-up Hari Ini ({dueToday.length})
          </h2>
        </div>

        {dueToday.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {dueToday.map((app) => renderFollowUpCard(app, 'today'))}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground py-3">Tidak ada jadwal follow-up untuk hari ini.</p>
        )}
      </div>

      {/* Upcoming Follow-ups */}
      <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-sm">
        <h2 className="text-sm font-bold text-foreground mb-1">Mendatang ({upcoming.length})</h2>
        <p className="text-xs text-muted-foreground mb-4">Agenda follow-up beberapa hari ke depan</p>

        {upcoming.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {upcoming.map((app) => renderFollowUpCard(app, 'upcoming'))}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground text-center py-6">
            Belum ada jadwal follow-up mendatang yang disetel.
          </p>
        )}
      </div>
    </div>
  );
};
