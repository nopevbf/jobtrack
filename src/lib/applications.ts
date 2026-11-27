import type { Database } from '../types/database.types';
import { getTodayLocalIsoDate } from './utils';

type JobApplicationRow = Database['public']['Tables']['job_applications']['Row'];

/**
 * Memformat tipe pekerjaan untuk tampilan tabel. Mengembalikan '-' jika null atau kosong.
 */
export function formatEmploymentType(type: string | null | undefined): string {
  if (!type || !type.trim()) {
    return '-';
  }
  return type.trim();
}

/**
 * Menyaring daftar lamaran berdasarkan tipe pekerjaan.
 */
export function filterApplicationsByEmploymentType(
  applications: JobApplicationRow[],
  employmentType: string | undefined | null
): JobApplicationRow[] {
  if (!employmentType || employmentType === 'all') {
    return applications;
  }
  return applications.filter((app) => app.employment_type === employmentType);
}

/**
 * Mengecek apakah lamaran pekerjaan cocok dengan kata kunci pencarian.
 * Mencakup nama perusahaan, posisi pekerjaan, tipe pekerjaan, dan catatan.
 */
export function matchesApplicationSearch(
  app: JobApplicationRow,
  keyword: string
): boolean {
  if (!keyword || !keyword.trim()) return true;
  const lower = keyword.trim().toLowerCase();

  const company = app.company_name?.toLowerCase() || '';
  const position = app.job_position?.toLowerCase() || '';
  const employmentType = app.employment_type?.toLowerCase() || '';
  const notes = app.notes?.toLowerCase() || '';

  return (
    company.includes(lower) ||
    position.includes(lower) ||
    employmentType.includes(lower) ||
    notes.includes(lower)
  );
}

/**
 * Menghasilkan konten string CSV untuk seluruh data lamaran pekerjaan.
 * Menyisipkan kolom 'Tipe Pekerjaan' tepat di antara 'Posisi' dan 'Status'.
 */
export function buildApplicationsCsvContent(
  applications: JobApplicationRow[]
): string {
  const headers = [
    'ID',
    'Perusahaan',
    'Posisi',
    'Tipe Pekerjaan',
    'Status',
    'Prioritas',
    'Tanggal Melamar',
    'Ekspektasi Gaji',
    'Mata Uang',
    'Sumber',
    'Kontak Recruiter',
  ];

  const rows = applications.map((a) => [
    a.id,
    `"${(a.company_name || '').replace(/"/g, '""')}"`,
    `"${(a.job_position || '').replace(/"/g, '""')}"`,
    a.employment_type || '',
    a.status,
    a.priority,
    a.application_date,
    a.expected_salary || '',
    a.currency || 'IDR',
    `"${(a.job_source || '').replace(/"/g, '""')}"`,
    `"${(a.recruiter_name || '').replace(/"/g, '""')} (${(a.recruiter_email || '').replace(/"/g, '""')})"`,
  ]);

  return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
}

export const TERMINAL_FOLLOW_UP_STATUSES = ['Accepted', 'Rejected', 'Withdrawn'] as const;

export function isTerminalFollowUpStatus(status: string | null | undefined): boolean {
  if (!status) return false;
  return (TERMINAL_FOLLOW_UP_STATUSES as readonly string[]).includes(status);
}

export function normalizeIsoDateOnly(dateStr: string | null | undefined): string {
  if (!dateStr) return '';
  return String(dateStr).trim().slice(0, 10);
}

function parseTimestamp(ts: string | null | undefined): number {
  if (!ts) return 0;
  const parsed = Date.parse(ts);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function isValidIsoCalendarDate(isoDate: string): boolean {
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;

  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const day = parseInt(match[3], 10);
  if (month < 1 || month > 12) return false;

  const daysInMonth = new Date(year, month, 0).getDate();
  return day >= 1 && day <= daysInMonth;
}

/**
 * Menambahkan N hari ke tanggal ISO YYYY-MM-DD berbasis kalender lokal.
 */
export function addDaysToLocalIsoDate(baseIsoDate: string, days: number): string {
  const normalized = normalizeIsoDateOnly(baseIsoDate);
  const match = normalized.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return normalized;

  const date = new Date(
    parseInt(match[1], 10),
    parseInt(match[2], 10) - 1,
    parseInt(match[3], 10) + days
  );
  return getTodayLocalIsoDate(date);
}

/**
 * Memvalidasi tanggal follow-up baru saat tombol Simpan ditekan.
 * Input kosong/tidak lengkap selalu ditolak (penghapusan hanya via tombol Hapus Jadwal).
 */
export function validateFollowUpRescheduleDate(
  isoDate: string | null | undefined,
  todayIsoDate: string = getTodayLocalIsoDate()
): { valid: boolean; normalizedDate?: string; error?: string } {
  const normalized = normalizeIsoDateOnly(isoDate);
  if (!normalized) {
    return {
      valid: false,
      error: 'Masukkan tanggal follow-up yang valid (DD/MM/YYYY), atau gunakan tombol Hapus Jadwal.',
    };
  }

  if (!isValidIsoCalendarDate(normalized)) {
    return {
      valid: false,
      error: 'Tanggal follow-up tidak valid.',
    };
  }

  if (normalized < normalizeIsoDateOnly(todayIsoDate)) {
    return {
      valid: false,
      error: 'Jadwal follow-up tidak boleh sebelum hari ini.',
    };
  }

  return { valid: true, normalizedDate: normalized };
}

/**
 * Mengurutkan lamaran dengan urutan terbaru paling atas:
 * application_date DESC -> created_at DESC -> id DESC.
 */
export function sortApplicationsLatestFirst(
  applications: JobApplicationRow[]
): JobApplicationRow[] {
  return [...applications].sort((a, b) => {
    const dateCompare = normalizeIsoDateOnly(b.application_date).localeCompare(
      normalizeIsoDateOnly(a.application_date)
    );
    if (dateCompare !== 0) return dateCompare;

    const createdCompare = parseTimestamp(b.created_at) - parseTimestamp(a.created_at);
    if (createdCompare !== 0) return createdCompare;

    return (b.id || '').localeCompare(a.id || '');
  });
}

/**
 * Mengurutkan jadwal follow-up terdekat/paling lewat terlebih dahulu:
 * follow_up_date ASC -> created_at DESC -> id DESC.
 */
export function sortFollowUpApplications(
  applications: JobApplicationRow[]
): JobApplicationRow[] {
  return [...applications].sort((a, b) => {
    const dateCompare = normalizeIsoDateOnly(a.follow_up_date).localeCompare(
      normalizeIsoDateOnly(b.follow_up_date)
    );
    if (dateCompare !== 0) return dateCompare;

    const createdCompare = parseTimestamp(b.created_at) - parseTimestamp(a.created_at);
    if (createdCompare !== 0) return createdCompare;

    return (b.id || '').localeCompare(a.id || '');
  });
}

/**
 * Mengelompokkan lamaran aktif berjadwal follow-up menjadi overdue, dueToday, dan upcoming.
 */
export function partitionFollowUpApplications(
  applications: JobApplicationRow[],
  todayIsoDate: string = getTodayLocalIsoDate()
): {
  overdue: JobApplicationRow[];
  dueToday: JobApplicationRow[];
  upcoming: JobApplicationRow[];
} {
  const today = normalizeIsoDateOnly(todayIsoDate);
  const activeWithFollowUp = applications.filter(
    (app) => Boolean(normalizeIsoDateOnly(app.follow_up_date)) && !isTerminalFollowUpStatus(app.status)
  );

  const overdue: JobApplicationRow[] = [];
  const dueToday: JobApplicationRow[] = [];
  const upcoming: JobApplicationRow[] = [];

  for (const app of activeWithFollowUp) {
    const date = normalizeIsoDateOnly(app.follow_up_date);
    if (date < today) {
      overdue.push(app);
    } else if (date === today) {
      dueToday.push(app);
    } else {
      upcoming.push(app);
    }
  }

  return {
    overdue: sortFollowUpApplications(overdue),
    dueToday: sortFollowUpApplications(dueToday),
    upcoming: sortFollowUpApplications(upcoming),
  };
}

/**
 * Mengurutkan catatan wawancara terbaru di posisi paling atas:
 * created_at DESC -> id DESC.
 */
export function sortNotesLatestFirst<T extends { id: string; created_at: string }>(
  notes: T[]
): T[] {
  return [...notes].sort((a, b) => {
    const createdCompare = parseTimestamp(b.created_at) - parseTimestamp(a.created_at);
    if (createdCompare !== 0) return createdCompare;

    return (b.id || '').localeCompare(a.id || '');
  });
}
