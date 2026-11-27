import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Download, ExternalLink, Loader2, AlertCircle } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { formatFileSize } from '../../lib/utils';

export interface PreviewImageTarget {
  fileName: string;
  fileSize?: number | null;
  storagePath?: string | null;
  file?: File | null;
}

interface ImagePreviewModalProps {
  target: PreviewImageTarget | null;
  onClose: () => void;
}

function triggerDownloadLink(href: string, fileName: string) {
  const link = document.createElement('a');
  link.href = href;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

const ImagePreviewDialog: React.FC<{
  target: PreviewImageTarget;
  onClose: () => void;
}> = ({ target, onClose }) => {
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(target.storagePath && !target.file));
  const [errorMessage, setErrorMessage] = useState<string | null>(
    !target.file && !target.storagePath ? 'Sumber gambar tidak tersedia.' : null
  );
  const [isDownloading, setIsDownloading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;

    if (target.file) {
      objectUrl = URL.createObjectURL(target.file);
      setResolvedUrl(objectUrl);
      setIsLoading(false);
      setErrorMessage(null);
    } else if (target.storagePath) {
      supabase.storage
        .from('job-attachments')
        .createSignedUrl(target.storagePath, 300)
        .then(({ data, error }) => {
          if (cancelled) return;
          if (error || !data?.signedUrl) {
            setErrorMessage(error?.message || 'Gagal memuat pratinjau gambar.');
            setIsLoading(false);
            return;
          }
          setResolvedUrl(data.signedUrl);
          setIsLoading(false);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          setErrorMessage(err instanceof Error ? err.message : 'Gagal memuat pratinjau gambar.');
          setIsLoading(false);
        });
    }

    return () => {
      cancelled = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [target]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [onClose]);

  const handleDownload = async () => {
    if (target.file && resolvedUrl) {
      triggerDownloadLink(resolvedUrl, target.fileName);
      return;
    }

    if (!target.storagePath) return;

    setIsDownloading(true);
    try {
      const { data, error } = await supabase.storage
        .from('job-attachments')
        .createSignedUrl(target.storagePath, 60, { download: target.fileName });

      if (error || !data?.signedUrl) {
        if (resolvedUrl) {
          window.open(resolvedUrl, '_blank', 'noopener,noreferrer');
          return;
        }
        throw error || new Error('Gagal membuat tautan unduhan.');
      }

      triggerDownloadLink(data.signedUrl, target.fileName);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal mengunduh gambar.');
    } finally {
      setIsDownloading(false);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Pratinjau ${target.fileName}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
    >
      <div className="relative flex w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-sm font-bold text-foreground">{target.fileName}</h3>
            {target.fileSize !== undefined && target.fileSize !== null && (
              <p className="text-[11px] text-muted-foreground">
                {formatFileSize(target.fileSize)}
              </p>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {resolvedUrl && !errorMessage && (
              <button
                type="button"
                onClick={() => window.open(resolvedUrl, '_blank', 'noopener,noreferrer')}
                title="Buka di tab baru"
                className="flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-muted transition"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Buka Tab Baru</span>
              </button>
            )}

            {(target.file || target.storagePath) && (
              <button
                type="button"
                onClick={handleDownload}
                disabled={isDownloading || (!!target.file && !resolvedUrl)}
                title="Unduh gambar"
                className="flex items-center gap-1.5 rounded-lg bg-brand-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50 transition"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{isDownloading ? 'Mengunduh...' : 'Unduh'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pratinjau"
              title="Tutup (Esc)"
              className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex min-h-[300px] max-h-[80vh] items-center justify-center bg-black/40 p-4">
          {isLoading ? (
            <div className="flex flex-col items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin text-brand-500" />
              <span>Memuat pratinjau gambar...</span>
            </div>
          ) : errorMessage ? (
            <div className="flex flex-col items-center gap-2 text-center text-xs text-destructive max-w-md">
              <AlertCircle className="h-7 w-7" />
              <p className="font-medium">{errorMessage}</p>
            </div>
          ) : resolvedUrl ? (
            <img
              src={resolvedUrl}
              alt={target.fileName}
              onError={() => setErrorMessage('Gagal memuat gambar pratinjau.')}
              className="max-h-[74vh] max-w-full rounded-lg object-contain shadow-lg"
            />
          ) : null}
        </div>
      </div>
    </div>,
    document.body
  );
};

export const ImagePreviewModal: React.FC<ImagePreviewModalProps> = ({ target, onClose }) => {
  if (!target) return null;

  const targetKey = `${target.storagePath ?? 'local'}:${target.fileName}:${target.file?.size ?? target.fileSize ?? ''}`;
  return <ImagePreviewDialog key={targetKey} target={target} onClose={onClose} />;
};
