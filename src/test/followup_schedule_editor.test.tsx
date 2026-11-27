import { describe, it, expect, vi, beforeEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { FollowUpScheduleEditor } from '../components/applications/FollowUpScheduleEditor';

describe('FollowUpScheduleEditor Component (TDD & ISTQB)', () => {
  const todayIso = '2026-11-27';

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('FUP-UI-001: Preset cepat (Besok, +3 Hari, +7 Hari) dihitung dari hari ini lokal dan bisa disimpan', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const onCancel = vi.fn();

    render(
      <FollowUpScheduleEditor
        currentDate="2026-11-10"
        todayIsoDate={todayIso}
        onSave={onSave}
        onCancel={onCancel}
      />
    );

    const textInput = screen.getByPlaceholderText('DD/MM/YYYY') as HTMLInputElement;
    expect(textInput.value).toBe('10/11/2026');

    fireEvent.click(screen.getByRole('button', { name: /Besok/i }));
    expect(textInput.value).toBe('28/11/2026');

    fireEvent.click(screen.getByRole('button', { name: /\+7 Hari/i }));
    expect(textInput.value).toBe('04/12/2026');

    fireEvent.click(screen.getByRole('button', { name: /\+3 Hari/i }));
    expect(textInput.value).toBe('30/11/2026');

    fireEvent.click(screen.getByRole('button', { name: /^Simpan$/i }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith('2026-11-30');
    });
  });

  it('FUP-UI-002: Menolak Simpan pada tanggal lampau atau input tidak lengkap/kosong tanpa memanggil onSave', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);

    render(
      <FollowUpScheduleEditor
        currentDate="2026-11-20"
        todayIsoDate={todayIso}
        onSave={onSave}
        onCancel={vi.fn()}
      />
    );

    // 1. Tanggal masih lampau
    fireEvent.click(screen.getByRole('button', { name: /^Simpan$/i }));
    expect(await screen.findByText(/sebelum hari ini/i)).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();

    // 2. Input ketikan tidak lengkap (DateInput mengirim '')
    const textInput = screen.getByPlaceholderText('DD/MM/YYYY');
    fireEvent.change(textInput, { target: { value: '271120' } });
    fireEvent.click(screen.getByRole('button', { name: /^Simpan$/i }));

    expect(await screen.findByText(/Masukkan tanggal follow-up yang valid/i)).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('FUP-UI-003: Tombol eksplisit Hapus Jadwal memanggil onSave(null)', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);

    render(
      <FollowUpScheduleEditor
        currentDate="2026-11-28"
        todayIsoDate={todayIso}
        onSave={onSave}
        onCancel={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Hapus Jadwal/i }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(null);
    });
  });

  it('FUP-UI-004: Menampilkan pesan error inline jika onSave gagal (reject)', async () => {
    const onSave = vi.fn().mockRejectedValue(new Error('Koneksi terputus'));

    render(
      <FollowUpScheduleEditor
        currentDate="2026-11-28"
        todayIsoDate={todayIso}
        onSave={onSave}
        onCancel={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /^Simpan$/i }));

    expect(await screen.findByText(/Koneksi terputus/i)).toBeInTheDocument();
  });

  it('FUP-UI-005: Menampilkan info status selesai saat isTerminalStatus=true dan mengisolasi event klik dari parent card', () => {
    const parentClickSpy = vi.fn();

    render(
      <div onClick={parentClickSpy}>
        <FollowUpScheduleEditor
          currentDate={null}
          todayIsoDate={todayIso}
          isTerminalStatus={true}
          onSave={vi.fn().mockResolvedValue(undefined)}
          onCancel={vi.fn()}
        />
      </div>
    );

    expect(screen.getByText(/tidak akan muncul di Follow-up Reminders/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Hapus Jadwal/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Besok/i }));
    expect(parentClickSpy).not.toHaveBeenCalled();
  });
});
