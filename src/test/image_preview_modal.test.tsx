import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ImagePreviewModal, type PreviewImageTarget } from '../components/common/ImagePreviewModal';

const mockCreateSignedUrl = vi.fn();

vi.mock('../lib/supabase', () => ({
  supabase: {
    storage: {
      from: () => ({
        createSignedUrl: mockCreateSignedUrl,
      }),
    },
  },
}));

describe('ImagePreviewModal Component (TDD & ISTQB)', () => {
  let createObjectURLSpy: ReturnType<typeof vi.fn>;
  let revokeObjectURLSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    createObjectURLSpy = vi.fn(() => 'blob:http://localhost/mock-image-url');
    revokeObjectURLSpy = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: createObjectURLSpy,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: revokeObjectURLSpy,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('MOD-ST-001: Tidak merender dialog ketika target bernilai null', () => {
    render(<ImagePreviewModal target={null} onClose={vi.fn()} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('MOD-FN-001: Menampilkan pratinjau file lokal beserta nama & ukuran, lalu revoke objectURL saat unmount', () => {
    const file = new File(['img-bytes'], 'foto.png', { type: 'image/png' });
    const target: PreviewImageTarget = {
      fileName: 'foto.png',
      fileSize: 2048,
      file,
    };

    const { unmount } = render(<ImagePreviewModal target={target} onClose={vi.fn()} />);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('foto.png')).toBeInTheDocument();
    expect(screen.getByText(/2\.0 KB/i)).toBeInTheDocument();

    const img = screen.getByAltText('foto.png') as HTMLImageElement;
    expect(img).toBeInTheDocument();
    expect(img.src).toContain('blob:http://localhost/mock-image-url');
    expect(createObjectURLSpy).toHaveBeenCalledWith(file);

    unmount();
    expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:http://localhost/mock-image-url');
  });

  it('MOD-FN-002: Menampilkan loading state lalu merender gambar dari Supabase signedUrl', async () => {
    let resolvePromise!: (value: any) => void;
    mockCreateSignedUrl.mockReturnValue(
      new Promise((resolve) => {
        resolvePromise = resolve;
      })
    );

    const target: PreviewImageTarget = {
      fileName: 'surat_lamaran.jpg',
      fileSize: 512000,
      storagePath: 'user-1/app-1/surat_lamaran.jpg',
    };

    render(<ImagePreviewModal target={target} onClose={vi.fn()} />);

    expect(screen.getByText(/Memuat pratinjau/i)).toBeInTheDocument();
    expect(mockCreateSignedUrl).toHaveBeenCalledWith('user-1/app-1/surat_lamaran.jpg', 300);

    resolvePromise({
      data: { signedUrl: 'https://example.supabase.co/storage/v1/object/sign/surat.jpg' },
      error: null,
    });

    const img = await screen.findByAltText('surat_lamaran.jpg');
    expect(img).toHaveAttribute('src', 'https://example.supabase.co/storage/v1/object/sign/surat.jpg');
  });

  it('MOD-FN-003: Klik tombol Unduh untuk file Supabase memanggil createSignedUrl dengan opsi download', async () => {
    mockCreateSignedUrl
      .mockResolvedValueOnce({
        data: { signedUrl: 'https://example.supabase.co/preview.png' },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { signedUrl: 'https://example.supabase.co/download.png?download=porto.png' },
        error: null,
      });

    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    const target: PreviewImageTarget = {
      fileName: 'porto.png',
      fileSize: 1024,
      storagePath: 'user-1/app-1/porto.png',
    };

    render(<ImagePreviewModal target={target} onClose={vi.fn()} />);

    await screen.findByAltText('porto.png');
    const downloadBtn = screen.getByRole('button', { name: /Unduh/i });
    fireEvent.click(downloadBtn);

    await waitFor(() => {
      expect(mockCreateSignedUrl).toHaveBeenCalledWith('user-1/app-1/porto.png', 60, {
        download: 'porto.png',
      });
    });
    expect(clickSpy).toHaveBeenCalled();
  });

  it('MOD-ERR-001: Menampilkan pesan error saat createSignedUrl gagal atau saat img error terpicu', async () => {
    mockCreateSignedUrl.mockResolvedValueOnce({
      data: null,
      error: new Error('Signed URL expired'),
    });

    const target: PreviewImageTarget = {
      fileName: 'rusak.png',
      storagePath: 'user-1/app-1/rusak.png',
    };

    const { rerender } = render(<ImagePreviewModal target={target} onClose={vi.fn()} />);

    expect(await screen.findByText(/Signed URL expired/i)).toBeInTheDocument();

    // Uji error saat <img> gagal dimuat oleh browser
    const localTarget: PreviewImageTarget = {
      fileName: 'corrupt.jpg',
      file: new File(['bad'], 'corrupt.jpg', { type: 'image/jpeg' }),
    };

    rerender(<ImagePreviewModal target={localTarget} onClose={vi.fn()} />);
    const img = await screen.findByAltText('corrupt.jpg');
    fireEvent.error(img);

    expect(await screen.findByText(/Gagal memuat gambar/i)).toBeInTheDocument();
  });

  it('MOD-UX-001: Menutup modal via tombol X, klik backdrop, dan tombol Escape tanpa membocorkan Escape ke parent', () => {
    const onClose = vi.fn();
    const parentEscapeSpy = vi.fn();
    window.addEventListener('keydown', parentEscapeSpy);

    const target: PreviewImageTarget = {
      fileName: 'ui.png',
      file: new File(['x'], 'ui.png', { type: 'image/png' }),
    };

    render(<ImagePreviewModal target={target} onClose={onClose} />);

    // 1. Tombol X
    fireEvent.click(screen.getByRole('button', { name: /Tutup pratinjau/i }));
    expect(onClose).toHaveBeenCalledTimes(1);

    // 2. Backdrop click
    const backdrop = screen.getByRole('dialog');
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(2);

    // 3. Tombol Escape (tidak bocor ke parent listener)
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(3);
    expect(parentEscapeSpy).not.toHaveBeenCalled();

    window.removeEventListener('keydown', parentEscapeSpy);
  });
});
