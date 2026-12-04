import React, { useState, useRef } from 'react';
import {
  FolderOpen,
  Play,
  FileText,
  CheckCircle2,
  RefreshCw,
  Sparkles,
  ArrowRight,
  UploadCloud,
  Trash2,
  Eye,
  History as HistoryIcon,
  FileCheck,
} from 'lucide-react';
import { HistoryRecord, ExtractedInvoiceData, InvoiceStatus } from '../types';
import { analyzeInvoicePDF } from '../services/pdfExtractor';
import { generateInvoiceFileName, generateTargetFolderPath } from '../services/fileOrganizer';
import { db } from '../services/db';
import { localStore } from '../services/localStore';
import { generateSampleInvoiceFiles } from '../utils/samplePdfGenerator';
import { PdfViewerModal } from './PdfViewerModal';
import { AppTabId } from './Sidebar';

interface UploadDataPageProps {
  onDataUploaded: () => void;
  onNavigateTab: (tab: AppTabId) => void;
}

interface IngestedItem {
  id: string;
  file: File;
  originalFileName: string;
  fileSize: number;
  extractedData: ExtractedInvoiceData | null;
  historyRecord: HistoryRecord | null;
  status: 'PENDENTE' | 'ANALISANDO' | 'SUCESSO' | 'REVISAR' | 'DUPLICADA' | 'ERRO';
  errorMessage?: string;
}

export const UploadDataPage: React.FC<UploadDataPageProps> = ({
  onDataUploaded,
  onNavigateTab,
}) => {
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [folderName, setFolderName] = useState<string>('');
  const [isDragOver, setIsDragOver] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [items, setItems] = useState<IngestedItem[]>([]);
  const [autoRegisterClients, setAutoRegisterClients] = useState(true);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [selectedPdfToView, setSelectedPdfToView] = useState<HistoryRecord | null>(null);
  const [completedSummary, setCompletedSummary] = useState<{
    total: number;
    success: number;
    pending: number;
    duplicates: number;
    clientsAdded: number;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const prepareFiles = (files: File[], folderLabel?: string) => {
    const pdfs = files.filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );

    setSelectedFiles(pdfs);
    setFolderName(folderLabel || `${pdfs.length} nota(s) em PDF selecionada(s)`);
    setCompletedSummary(null);

    const initialItems: IngestedItem[] = pdfs.map((file, idx) => ({
      id: `ingest_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 6)}`,
      file,
      originalFileName: file.name,
      fileSize: file.size,
      extractedData: null,
      historyRecord: null,
      status: 'PENDENTE',
    }));

    setItems(initialItems);
  };

  const handleFolderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const allFiles = Array.from(e.target.files);
      const pdfs = allFiles.filter(
        (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
      );
      const firstRelPath = allFiles[0].webkitRelativePath || '';
      const dirName = firstRelPath ? firstRelPath.split('/')[0] : 'Pasta selecionada';
      prepareFiles(pdfs, dirName);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      prepareFiles(Array.from(e.target.files));
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      prepareFiles(Array.from(e.dataTransfer.files), 'Arquivos arrastados');
    }
  };

  const handleLoadSamples = async () => {
    const sampleFiles = await generateSampleInvoiceFiles();
    prepareFiles(sampleFiles, 'Exemplos Demonstrativos (5 PDFs)');
  };

  const handleClearSelection = () => {
    setSelectedFiles([]);
    setFolderName('');
    setItems([]);
    setCompletedSummary(null);
    setCurrentIndex(0);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (folderInputRef.current) folderInputRef.current.value = '';
  };

  const handleStartIngestion = async () => {
    if (items.length === 0 || isProcessing) return;

    setIsProcessing(true);
    setCompletedSummary(null);

    const settings = db.getSettings();
    let successCount = 0;
    let reviewCount = 0;
    let duplicatesCount = 0;
    let newClientsCount = 0;

    const updatedItems = [...items];

    for (let i = 0; i < updatedItems.length; i++) {
      setCurrentIndex(i + 1);
      const current = updatedItems[i];
      current.status = 'ANALISANDO';
      setItems([...updatedItems]);

      try {
        const extracted = await analyzeInvoicePDF(current.file, current.originalFileName);
        current.extractedData = extracted;

        const isKnown = extracted.selectedClient !== null;
        const clientName = extracted.selectedClient?.name || 'OUTROS';
        const cnpj = extracted.selectedClient?.cnpj || '00.000.000/0000-00';
        const clean = extracted.selectedClient?.cleanCnpj || '00000000000000';
        const val = extracted.valorTotal || 0;

        if (skipDuplicates) {
          const dup = db.isDuplicateInvoice({
            invoiceNumber: extracted.numeroNota,
            cleanCnpj: clean,
            invoiceDate: extracted.dataEmissao,
            originalFileName: current.originalFileName,
            invoiceValue: extracted.valorTotal,
          });
          if (dup) {
            current.historyRecord = dup;
            current.status = 'DUPLICADA';
            duplicatesCount++;
            setItems([...updatedItems]);
            continue;
          }
        }

        if (
          autoRegisterClients &&
          extracted.selectedClient &&
          !extracted.selectedClient.isPreRegistered
        ) {
          db.addOrUpdateClient({
            cnpj: extracted.selectedClient.cnpj,
            customName: extracted.selectedClient.name,
            razaoSocial: extracted.selectedClient.name,
          });
          newClientsCount++;
        }

        const pdfStorageId = `pdf_${Date.now()}_${i}_${Math.random().toString(36).substring(2, 7)}`;
        await localStore.savePdf(pdfStorageId, current.file);

        const generatedFileName = generateInvoiceFileName(
          extracted,
          clientName,
          settings.namingPattern
        );
        const { folderPath } = generateTargetFolderPath(extracted, settings, clientName);
        const targetPath = `${folderPath}/${generatedFileName}`;

        const hasValidValue = val > 0;
        const isComplete = isKnown && hasValidValue && !extracted.needsOcr;
        const recordStatus: InvoiceStatus = isComplete ? 'PROCESSADO' : 'REVISAR';

        const savedRecord = db.addHistoryRecord({
          originalFileName: current.originalFileName,
          generatedFileName,
          clientName,
          cnpj,
          cleanCnpj: clean,
          invoiceNumber: extracted.numeroNota || 'S_N',
          invoiceDate: extracted.dataEmissao || '-',
          invoiceValue: val,
          invoiceValueFormatted: extracted.valorTotalFormatted || 'R$ 0,00',
          targetPath,
          storedFilePath: targetPath,
          storageProvider: 'local',
          hasOriginalPdf: true,
          pdfStorageId,
          status: recordStatus,
          identificationMethod: extracted.identificationMethod,
          diagnosticSummary: extracted.diagnosticNotes || 'Importado via Importar Lote',
          rawTextSnippet: extracted.rawText?.slice(0, 2000),
        });

        if (clean && clean !== '00000000000000') {
          db.incrementClientStats(clean, val);
        }

        current.historyRecord = savedRecord;
        current.status = isComplete ? 'SUCESSO' : 'REVISAR';

        if (isComplete) successCount++;
        else reviewCount++;
      } catch (err: any) {
        console.error(`Erro ao analisar nota ${current.originalFileName}:`, err);
        current.status = 'ERRO';
        current.errorMessage = err.message || 'Erro no processamento da nota fiscal.';
      }

      setItems([...updatedItems]);
    }

    setIsProcessing(false);
    setCompletedSummary({
      total: updatedItems.length,
      success: successCount,
      pending: reviewCount,
      duplicates: duplicatesCount,
      clientsAdded: newClientsCount,
    });

    onDataUploaded();
  };

  const getStatusBadge = (status: IngestedItem['status']) => {
    switch (status) {
      case 'SUCESSO':
        return (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            Importada
          </span>
        );
      case 'DUPLICADA':
        return (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-500">
            <span className="w-1.5 h-1.5 rounded-full bg-zinc-400" />
            Já existia
          </span>
        );
      case 'REVISAR':
        return (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-700 dark:text-amber-400">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
            Revisão
          </span>
        );
      case 'ANALISANDO':
        return (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
            <RefreshCw className="w-3 h-3 animate-spin" />
            Lendo
          </span>
        );
      case 'ERRO':
        return (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-rose-600 dark:text-rose-400">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
            Erro
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-400">
            <span className="w-1.5 h-1.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
            Aguardando
          </span>
        );
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-5 text-zinc-900 dark:text-zinc-100">
      <input
        type="file"
        ref={folderInputRef}
        onChange={handleFolderChange}
        {...({ webkitdirectory: '', directory: '' } as any)}
        className="hidden"
      />
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        multiple
        accept=".pdf"
        className="hidden"
      />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Importar Lote</h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Alimente o histórico, os gráficos mensais e a previsão de impostos sem alterar arquivos em disco.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {items.length > 0 && (
            <button
              id="btn-clear-upload-selection"
              onClick={handleClearSelection}
              disabled={isProcessing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-rose-600 bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] cursor-pointer disabled:opacity-40"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Limpar</span>
            </button>
          )}

          <button
            id="btn-upload-load-samples"
            onClick={() => void handleLoadSamples()}
            disabled={isProcessing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer disabled:opacity-40"
          >
            <Sparkles className="w-3.5 h-3.5 text-zinc-500" />
            <span>Exemplos</span>
          </button>
        </div>
      </div>

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDrop}
        className={`p-8 rounded-xl border transition-colors ${
          isDragOver
            ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-100/80 dark:bg-zinc-800/50'
            : 'border-dashed border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#16181D]'
        }`}
      >
        <div className="flex flex-col items-center text-center max-w-md mx-auto space-y-3">
          <div className="w-10 h-10 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 flex items-center justify-center">
            {selectedFiles.length > 0 ? (
              <FileCheck className="w-5 h-5 text-emerald-600" />
            ) : (
              <UploadCloud className="w-5 h-5" />
            )}
          </div>

          <div>
            <h3 className="text-sm font-semibold">
              {selectedFiles.length > 0 ? folderName : 'Selecione uma pasta ou PDFs'}
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              {selectedFiles.length > 0
                ? `${selectedFiles.length} PDF(s) prontos para leitura`
                : 'Arraste uma pasta de notas fiscais para cá ou escolha abaixo'}
            </p>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              id="btn-select-folder-to-ingest"
              type="button"
              disabled={isProcessing}
              onClick={() => folderInputRef.current?.click()}
              className="px-3.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-950 disabled:opacity-40 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Selecionar pasta</span>
            </button>

            <button
              id="btn-select-files-to-ingest"
              type="button"
              disabled={isProcessing}
              onClick={() => fileInputRef.current?.click()}
              className="px-3.5 py-1.5 rounded-lg border border-[#E6E6E1] dark:border-[#262930] bg-white dark:bg-[#16181D] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-40 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Arquivos soltos</span>
            </button>
          </div>
        </div>
      </div>

      {/* Action Bar */}
      {selectedFiles.length > 0 && (
        <div className="p-4 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoRegisterClients}
                onChange={(e) => setAutoRegisterClients(e.target.checked)}
                disabled={isProcessing}
                className="rounded border-zinc-300 cursor-pointer"
              />
              <span>Cadastrar novos clientes automaticamente</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={skipDuplicates}
                onChange={(e) => setSkipDuplicates(e.target.checked)}
                disabled={isProcessing}
                className="rounded border-zinc-300 cursor-pointer"
              />
              <span>Pular notas já existentes no histórico</span>
            </label>
          </div>

          <button
            id="btn-start-ingest-to-history"
            type="button"
            onClick={handleStartIngestion}
            disabled={isProcessing || items.length === 0}
            className="px-4 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-950 disabled:opacity-40 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
          >
            {isProcessing ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Importando ({currentIndex}/{items.length})...</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                <span>Importar {items.length} notas</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Progress */}
      {isProcessing && (
        <div className="p-3.5 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] space-y-1.5">
          <div className="flex items-center justify-between text-xs font-medium">
            <span>Progresso da importação</span>
            <span className="tabular-nums">{Math.round((currentIndex / items.length) * 100)}%</span>
          </div>
          <div className="w-full h-1.5 bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-zinc-900 dark:bg-zinc-100 transition-all duration-200"
              style={{ width: `${(currentIndex / items.length) * 100}%` }}
            />
          </div>
        </div>
      )}

      {/* Summary */}
      {completedSummary && (
        <div className="p-4 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Importação concluída: {completedSummary.total} arquivo(s) analisado(s)</span>
            </div>
            <p className="text-[11px] text-zinc-500">
              {completedSummary.success} gravadas · {completedSummary.pending} revisão ·{' '}
              {completedSummary.duplicates} já no histórico · {completedSummary.clientsAdded} novos clientes
            </p>
          </div>

          <button
            id="btn-go-to-history"
            onClick={() => onNavigateTab('history')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 cursor-pointer shrink-0"
          >
            <HistoryIcon className="w-3.5 h-3.5" />
            <span>Ver no Histórico</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Table */}
      {items.length > 0 && (
        <div className="bg-white dark:bg-[#16181D] rounded-xl border border-[#E6E6E1] dark:border-[#262930] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E6E6E1] dark:border-[#262930] flex items-center justify-between text-xs">
            <span className="font-semibold">Notas Selecionadas ({items.length})</span>
            <span className="text-zinc-500 tabular-nums">
              {items.filter((i) => i.status === 'SUCESSO').length} gravadas
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF9F7] dark:bg-[#1B1E24] border-b border-[#E6E6E1] dark:border-[#262930] text-zinc-500 font-medium uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-2.5 px-4">Arquivo</th>
                  <th className="py-2.5 px-4">NF</th>
                  <th className="py-2.5 px-4">Cliente</th>
                  <th className="py-2.5 px-4">CNPJ</th>
                  <th className="py-2.5 px-4 text-right">Valor</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEFEA] dark:divide-[#23262E]">
                {items.map((item) => {
                  const ext = item.extractedData;
                  const client = ext?.selectedClient;

                  return (
                    <tr key={item.id} className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/35">
                      <td className="py-2.5 px-4 max-w-xs">
                        <span className="font-medium block truncate" title={item.originalFileName}>
                          {item.originalFileName}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-zinc-700 dark:text-zinc-300">
                        {ext?.numeroNota || '-'}
                      </td>
                      <td className="py-2.5 px-4 max-w-[180px]">
                        <span className="truncate block">
                          {client ? client.name : 'Pendente'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-zinc-500 text-[11px]">
                        {client?.cnpj || '-'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-medium tabular-nums">
                        {ext?.valorTotalFormatted || '-'}
                      </td>
                      <td className="py-2.5 px-4">{getStatusBadge(item.status)}</td>
                      <td className="py-2.5 px-4 text-right">
                        {item.historyRecord && (
                          <button
                            type="button"
                            onClick={() => setSelectedPdfToView(item.historyRecord)}
                            className="px-2 py-1 rounded-md text-[11px] font-medium bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" /> PDF
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {selectedPdfToView && (
        <PdfViewerModal item={selectedPdfToView} onClose={() => setSelectedPdfToView(null)} />
      )}
    </div>
  );
};
