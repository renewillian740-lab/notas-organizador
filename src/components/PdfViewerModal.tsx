import React, { useState, useEffect } from 'react';
import {
  X,
  FileText,
  Download,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  RefreshCw,
  AlertCircle,
  HardDrive,
} from 'lucide-react';
import { localStore } from '../services/localStore';

interface PdfViewerModalProps {
  item: {
    id?: string;
    pdfStorageId?: string;
    originalFileName: string;
    generatedFileName?: string;
    storageBucket?: string;
    storagePath?: string;
    storageUrl?: string;
    storageViewUrl?: string;
    storageDownloadUrl?: string;
    blobUrl?: string;
    blobPathname?: string;
    blobViewUrl?: string;
    fileUrl?: string;
    file?: File;
  };
  onClose: () => void;
}

export const PdfViewerModal: React.FC<PdfViewerModalProps> = ({ item, onClose }) => {
  const [pdfSourceUrl, setPdfSourceUrl] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [storageLabel, setStorageLabel] = useState<string>('IndexedDB Local');

  useEffect(() => {
    let objectUrlToRevoke: string | null = null;
    let cancelled = false;

    async function resolvePdfUrl() {
      setLoading(true);
      setError(null);

      try {
        // 1. Arquivo File em memória (durante organização de pastas)
        if (item.file) {
          objectUrlToRevoke = URL.createObjectURL(item.file);
          if (!cancelled) {
            setPdfSourceUrl(objectUrlToRevoke);
            setStorageLabel('Arquivo em memória');
            setLoading(false);
          }
          return;
        }

        // 2. IndexedDB local (persistido ao processar ou importar)
        const lookupKey = item.pdfStorageId || item.id;
        if (lookupKey) {
          const localBlob = await localStore.getPdf(lookupKey);
          if (localBlob) {
            objectUrlToRevoke = URL.createObjectURL(localBlob);
            if (!cancelled) {
              setPdfSourceUrl(objectUrlToRevoke);
              setStorageLabel('Armazenamento local (IndexedDB)');
              setLoading(false);
            }
            return;
          }
        }

        // 3. URL remota explícita válida (não-local, não endpoint removido)
        const candidateUrl = item.fileUrl || item.storageUrl || item.blobUrl;
        if (
          candidateUrl &&
          !candidateUrl.startsWith('/Users/') &&
          !candidateUrl.startsWith('/api/storage/')
        ) {
          if (!cancelled) {
            setPdfSourceUrl(candidateUrl);
            setStorageLabel('Arquivo remoto');
            setLoading(false);
          }
          return;
        }

        if (!cancelled) {
          setError(
            'O PDF original desta nota não está salvo no armazenamento local deste navegador. Importe ou organize a pasta novamente para habilitar a pré-visualização.'
          );
          setLoading(false);
        }
      } catch (err: any) {
        console.error('Erro ao abrir PDF:', err);
        if (!cancelled) {
          setError('Não foi possível carregar o PDF original.');
          setLoading(false);
        }
      }
    }

    void resolvePdfUrl();

    return () => {
      cancelled = true;
      if (objectUrlToRevoke) {
        URL.revokeObjectURL(objectUrlToRevoke);
      }
    };
  }, [item]);

  const handleDownload = () => {
    if (!pdfSourceUrl) return;
    const a = document.createElement('a');
    a.href = pdfSourceUrl;
    a.download = item.generatedFileName || item.originalFileName || 'nota_fiscal.pdf';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleOpenNewTab = () => {
    if (pdfSourceUrl) {
      window.open(pdfSourceUrl, '_blank');
    }
  };

  return (
    <div
      id="pdf-viewer-modal-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-zinc-950/75 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        id="pdf-viewer-modal-container"
        className="bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] rounded-xl shadow-2xl w-full max-w-5xl h-[90vh] flex flex-col overflow-hidden text-zinc-900 dark:text-zinc-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#E6E6E1] dark:border-[#262930] flex items-center justify-between gap-3 bg-[#FAF9F7] dark:bg-[#111317]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold truncate">{item.originalFileName}</h2>
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/70 shrink-0">
                  <ShieldCheck className="w-3 h-3" />
                  Original preservado
                </span>
              </div>
              <div className="flex items-center gap-2 mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                <span className="inline-flex items-center gap-1">
                  <HardDrive className="w-3 h-3" />
                  {storageLabel}
                </span>
                {item.generatedFileName && (
                  <>
                    <span>•</span>
                    <span className="truncate font-mono">{item.generatedFileName}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {pdfSourceUrl && (
              <>
                <button
                  id="btn-pdf-new-tab"
                  onClick={handleOpenNewTab}
                  title="Abrir em nova aba"
                  className="px-2.5 py-1.5 rounded-lg border border-[#E6E6E1] dark:border-[#262930] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-medium"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Nova aba</span>
                </button>

                <button
                  id="btn-pdf-download"
                  onClick={handleDownload}
                  title="Baixar PDF"
                  className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-950 transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-medium"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Baixar PDF</span>
                </button>
              </>
            )}

            <button
              id="btn-pdf-close"
              onClick={onClose}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Info Strip */}
        <div className="bg-[#F7F7F5] dark:bg-[#14161B] px-5 py-2 border-b border-[#E6E6E1] dark:border-[#262930] flex items-center justify-between text-[11px] text-zinc-600 dark:text-zinc-400">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>
              Visualização direta do arquivo PDF original sem alteração da assinatura ou camada fiscal.
            </span>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 bg-zinc-100 dark:bg-[#0B0C0E] p-2 sm:p-4 relative flex flex-col items-center justify-center overflow-hidden">
          {loading && (
            <div className="flex flex-col items-center gap-2.5 text-zinc-500">
              <RefreshCw className="w-6 h-6 animate-spin" />
              <p className="text-xs font-medium">Carregando documento...</p>
            </div>
          )}

          {error && (
            <div className="max-w-md p-6 bg-white dark:bg-[#16181D] rounded-xl border border-[#E6E6E1] dark:border-[#262930] text-center space-y-2.5">
              <AlertCircle className="w-7 h-7 text-amber-600 dark:text-amber-400 mx-auto" />
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                PDF local indisponível
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">{error}</p>
            </div>
          )}

          {!loading && !error && pdfSourceUrl && (
            <iframe
              src={pdfSourceUrl}
              className="w-full h-full rounded-lg border border-[#E6E6E1] dark:border-[#262930] bg-white"
              title="Visualizador do PDF Original"
            />
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-2.5 border-t border-[#E6E6E1] dark:border-[#262930] bg-[#FAF9F7] dark:bg-[#111317] flex items-center justify-between text-xs text-zinc-500">
          <span className="truncate text-[11px] font-mono">
            {item.generatedFileName || item.originalFileName}
          </span>
          <button
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-zinc-200 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-300 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
