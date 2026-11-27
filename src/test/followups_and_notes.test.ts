import { describe, it, expect } from 'vitest';
import {
  addDaysToLocalIsoDate,
  validateFollowUpRescheduleDate,
  sortFollowUpApplications,
  partitionFollowUpApplications,
  isTerminalFollowUpStatus,
  sortNotesLatestFirst,
} from '../lib/applications';
import type { Database } from '../types/database.types';

type JobApplicationRow = Database['public']['Tables']['job_applications']['Row'];

describe('Follow-up Reschedule & Notes Ordering (TDD & ISTQB)', () => {
  describe('ISTQB BVA: addDaysToLocalIsoDate', () => {
    it('FUP-DATE-001: Menambahkan +1, +3, +7 hari pada tanggal normal', () => {
      expect(addDaysToLocalIsoDate('2026-11-27', 1)).toBe('2026-11-28');
      expect(addDaysToLocalIsoDate('2026-11-27', 3)).toBe('2026-11-30');
      expect(addDaysToLocalIsoDate('2026-11-27', 7)).toBe('2026-12-04');
    });

    it('FUP-DATE-002: Menangani transisi akhir tahun dan tahun kabisat dengan benar', () => {
      expect(addDaysToLocalIsoDate('2026-12-30', 3)).toBe('2027-01-02');
      expect(addDaysToLocalIsoDate('2028-02-28', 1)).toBe('2028-02-29');
    });
  });

  describe('ISTQB EP & BVA: validateFollowUpRescheduleDate', () => {
    const today = '2026-11-27';

    it('FUP-BVA-001: Menerima tepat hari ini dan besok sebagai tanggal follow-up valid', () => {
      expect(validateFollowUpRescheduleDate('2026-11-27', today)).toEqual({
        valid: true,
        normalizedDate: '2026-11-27',
      });
      expect(validateFollowUpRescheduleDate('2026-11-28', today)).toEqual({
        valid: true,
        normalizedDate: '2026-11-28',
      });
    });

    it('FUP-BVA-002: Menolak tanggal kemarin (sebelum hari ini)', () => {
      const res = validateFollowUpRescheduleDate('2026-11-26', today);
      expect(res.valid).toBe(false);
      expect(res.error).toMatch(/sebelum hari ini/i);
    });

    it('FUP-EP-001: Menolak input kosong/null/undefined agar salah ketik tidak menghapus jadwal diam-diam', () => {
      expect(validateFollowUpRescheduleDate('', today).valid).toBe(false);
      expect(validateFollowUpRescheduleDate(null, today).valid).toBe(false);
      expect(validateFollowUpRescheduleDate(undefined, today).valid).toBe(false);
      expect(validateFollowUpRescheduleDate('', today).error).toMatch(/Hapus Jadwal/i);
    });

    it('FUP-EP-002: Menolak tanggal kalender tidak valid seperti 2026-02-31 atau format rusak', () => {
      expect(validateFollowUpRescheduleDate('2026-02-31', today).valid).toBe(false);
      expect(validateFollowUpRescheduleDate('abc', today).valid).toBe(false);
    });
  });

  describe('ISTQB Partition & Sorting: partitionFollowUpApplications & sortFollowUpApplications', () => {
    it('FUP-PART-001: Mengelompokkan overdue, dueToday, upcoming (termasuk timestamp ISO) & mengecualikan status selesai', () => {
      const apps = [
        { id: 'a-overdue', status: 'Applied', follow_up_date: '2026-11-25', created_at: '2026-11-20T08:00:00Z' },
        { id: 'a-today-iso', status: 'Screening', follow_up_date: '2026-11-27T00:00:00Z', created_at: '2026-11-21T08:00:00Z' },
        { id: 'a-upcoming', status: 'HR Interview', follow_up_date: '2026-11-30', created_at: '2026-11-22T08:00:00Z' },
        { id: 'a-accepted', status: 'Accepted', follow_up_date: '2026-11-25', created_at: '2026-11-22T08:00:00Z' },
        { id: 'a-rejected', status: 'Rejected', follow_up_date: '2026-11-27', created_at: '2026-11-22T08:00:00Z' },
        { id: 'a-withdrawn', status: 'Withdrawn', follow_up_date: '2026-11-29', created_at: '2026-11-22T08:00:00Z' },
        { id: 'a-none', status: 'Applied', follow_up_date: null, created_at: '2026-11-22T08:00:00Z' },
      ] as JobApplicationRow[];

      expect(isTerminalFollowUpStatus('Accepted')).toBe(true);
      expect(isTerminalFollowUpStatus('Rejected')).toBe(true);
      expect(isTerminalFollowUpStatus('Withdrawn')).toBe(true);
      expect(isTerminalFollowUpStatus('Applied')).toBe(false);

      const partitioned = partitionFollowUpApplications(apps, '2026-11-27');
      expect(partitioned.overdue.map((a) => a.id)).toEqual(['a-overdue']);
      expect(partitioned.dueToday.map((a) => a.id)).toEqual(['a-today-iso']);
      expect(partitioned.upcoming.map((a) => a.id)).toEqual(['a-upcoming']);
    });

    it('FUP-SORT-001: Mengurutkan follow_up_date ASC (terdekat/paling lewat dulu), tie-breaker created_at DESC & id DESC tanpa mutasi', () => {
      const apps = [
        { id: 'app-1', follow_up_date: '2026-12-05', created_at: '2026-11-20T08:00:00Z' },
        { id: 'app-2', follow_up_date: '2026-11-28', created_at: '2026-11-20T09:00:00Z' },
        { id: 'app-3', follow_up_date: '2026-11-28', created_at: '2026-11-21T10:00:00Z' },
      ] as JobApplicationRow[];

      const sorted = sortFollowUpApplications(apps);
      expect(sorted.map((a) => a.id)).toEqual(['app-3', 'app-2', 'app-1']);
      expect(apps.map((a) => a.id)).toEqual(['app-1', 'app-2', 'app-3']);
    });
  });

  describe('ISTQB Regression & BVA: sortNotesLatestFirst', () => {
    it('NOTE-REG-001: Catatan wawancara terbaru (created_at DESC) selalu paling atas', () => {
      const notes = [
        { id: 'n-pagi', created_at: '2026-11-27T08:00:00Z', content: 'Pagi' },
        { id: 'n-sore', created_at: '2026-11-27T16:30:00Z', content: 'Sore' },
        { id: 'n-siang', created_at: '2026-11-27T12:15:00Z', content: 'Siang' },
      ];

      const sorted = sortNotesLatestFirst(notes);
      expect(sorted.map((n) => n.id)).toEqual(['n-sore', 'n-siang', 'n-pagi']);
    });

    it('NOTE-BVA-001: Menangani array kosong, 1 item, timestamp sama (tie-breaker id DESC), timestamp rusak, dan immutability', () => {
      expect(sortNotesLatestFirst([])).toEqual([]);

      const single = [{ id: 'n-1', created_at: '2026-11-27T08:00:00Z' }];
      const singleSorted = sortNotesLatestFirst(single);
      expect(singleSorted).toEqual(single);
      expect(singleSorted).not.toBe(single);

      const tiedAndInvalid = [
        { id: 'n-a', created_at: '2026-11-27T08:00:00Z' },
        { id: 'n-bad', created_at: '' },
        { id: 'n-b', created_at: '2026-11-27T08:00:00Z' },
      ];
      const sorted = sortNotesLatestFirst(tiedAndInvalid);
      expect(sorted.map((n) => n.id)).toEqual(['n-b', 'n-a', 'n-bad']);
      expect(tiedAndInvalid.map((n) => n.id)).toEqual(['n-a', 'n-bad', 'n-b']);
    });
  });
});
