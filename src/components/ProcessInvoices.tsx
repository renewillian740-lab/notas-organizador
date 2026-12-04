import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  FolderOpen,
  Play,
  FileText,
  CheckCircle2,
  AlertTriangle,
  Eye,
  Archive,
  RefreshCw,
  Check,
  Trash2,
  FolderTree,
  List,
  FolderPlus,
  RotateCcw,
  Copy,
  MoveRight,
  ChevronDown,
  ChevronRight,
  FileCheck2,
  Sparkles,
} from 'lucide-react';
import { InvoiceItem, ExtractedInvoiceData } from '../types';
import { analyzeInvoicePDF } from '../services/pdfExtractor';
import {
  generateInvoiceFileName,
  generateTargetFolderPath,
  resolveDuplicateFileNames,
  collectPdfsFromDirectoryHandle,
  createOrganizedZipArchive,
  saveOrganizedFilesToDirectoryHandle,
  triggerBlobDownload,
} from '../services/fileOrganizer';
import { db } from '../services/db';
import { localStore } from '../services/localStore';
import { generateSampleInvoiceFiles } from '../utils/samplePdfGenerator';
import { formatBRL } from '../utils/monthUtils';
import { ReviewModal } from './ReviewModal';
import { InvoiceDetailModal } from './InvoiceDetailModal';
import { PdfViewerModal } from './PdfViewerModal';

interface ProcessInvoicesProps {
  onProcessingCompleted: () => void;
}

interface TreeFolderNode {
  name: string;
  fullPath: string;
  children: Map<string, TreeFolderNode>;
  files: InvoiceItem[];
  totalValue: number;
}

function buildFolderTree(items: InvoiceItem[]): TreeFolderNode {
  const root: TreeFolderNode = {
    name: 'Raiz',
    fullPath: '',
    children: new Map(),
    files: [],
    totalValue: 0,
  };

  for (const item of items) {
    const val = item.extractedData?.valorTotal || 0;
    const rawPath =
      item.targetFolderPath && item.targetFolderPath !== 'Aguardando processamento'
        ? item.targetFolderPath
        : 'Aguardando_analise';
    const segments = rawPath.split('/').filter(Boolean);

    let current = root;
    current.totalValue += val;
    let builtPath = '';

    for (const seg of segments) {
      builtPath = builtPath ? `${builtPath}/${seg}` : seg;
      let child = current.children.get(seg);
      if (!child) {
        child = {
          name: seg,
          fullPath: builtPath,
          children: new Map(),
          files: [],
          totalValue: 0,
        };
        current.children.set(seg, child);
      }
      child.totalValue += val;
      current = child;
    }

    current.files.push(item);
  }

  return root;
}

export const ProcessInvoices: React.FC<ProcessInvoicesProps> = ({
  onProcessingCompleted,
}) => {
  const [sourceFiles, setSourceFiles] = useState<File[]>([]);
  const [sourceDirName, setSourceDirName] = useState<string>('');
  const [sourceDirHandle, setSourceDirHandle] = useState<any>(null);
  const [customTargetDirHandle, setCustomTargetDirHandle] = useState<any>(null);
  const [savedSourceHandle, setSavedSourceHandle] = useState<any>(null);

  const [includeSubfolders, setIncludeSubfolders] = useState(false);
  const [organizeMode, setOrganizeMode] = useState<'copy' | 'move'>('copy');
  const [skipHistoryDuplicates, setSkipHistoryDuplicates] = useState(true);
  const [viewMode, setViewMode] = useState<'table' | 'tree'>('table');

  const [isDragOver, setIsDragOver] = useState(false);
  const [invoiceItems, setInvoiceItems] = useState<InvoiceItem[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [analyzedCount, setAnalyzedCount] = useState(0);
  const [totalToAnalyze, setTotalToAnalyze] = useState(0);
  const [currentProcessingFile, setCurrentProcessingFile] = useState('');
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({});

  // Modais e feedback
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [selectedDetailItem, setSelectedDetailItem] = useState<InvoiceItem | null>(null);
  const [selectedPdfToView, setSelectedPdfToView] = useState<InvoiceItem | null>(null);
  const [exportSuccessMessage, setExportSuccessMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    localStore.getDirHandle('last_source_dir').then((handle) => {
      if (handle) setSavedSourceHandle(handle);
    });
  }, []);

  const runAnalysis = async (itemsToAnalyze: InvoiceItem[]) => {
    if (itemsToAnalyze.length === 0) return;

    setIsAnalyzing(true);
    setAnalyzedCount(0);
    setTotalToAnalyze(itemsToAnalyze.length);
    setExportSuccessMessage(null);

    const settings = db.getSettings();
    const updatedItems: InvoiceItem[] = [...itemsToAnalyze];

    for (let i = 0; i < updatedItems.length; i++) {
      const current = updatedItems[i];
      setCurrentProcessingFile(current.originalFileName);

      try {
        const extracted = await analyzeInvoicePDF(current.file, current.originalFileName);

        let chosenClientName = 'CLIENTE_DESCONHECIDO';
        let status: 'IDENTIFICADO' | 'REVISAR' | 'ERRO' = 'IDENTIFICADO';
        let statusMessage = 'Identificado com sucesso';

        if (extracted.selectedClient) {
          chosenClientName = extracted.selectedClient.name;
          status = 'IDENTIFICADO';
          statusMessage = extracted.selectedClient.isPreRegistered
            ? `Cliente cadastrado: ${chosenClientName}`
            : `Identificado no documento: ${chosenClientName}`;
        } else if (extracted.candidateClients.length > 0) {
          chosenClientName = extracted.candidateClients[0].name;
          status = 'REVISAR';
          statusMessage = 'Múltiplos clientes potenciais encontrados';
        } else {
          status = 'REVISAR';
          statusMessage = 'Nenhum CNPJ conhecido localizado';
        }

        if (extracted.needsOcr) {
          status = 'REVISAR';
          statusMessage = 'Documento digitalizado / sem texto pesquisável';
        } else if (extracted.valorTotal === null || extracted.valorTotal <= 0) {
          const wasReview = status === 'REVISAR';
          status = 'REVISAR';
          statusMessage = wasReview
            ? `${statusMessage} • Valor não identificado`
            : 'Valor da nota não identificado (clique em Revisar para informar)';
        }

        const generatedFileName = generateInvoiceFileName(
          extracted,
          chosenClientName,
          settings.namingPattern
        );
        const { folderPath } = generateTargetFolderPath(extracted, settings, chosenClientName);

        const dupMatch = db.isDuplicateInvoice({
          invoiceNumber: extracted.numeroNota,
          cleanCnpj: extracted.selectedClient?.cleanCnpj,
          invoiceDate: extracted.dataEmissao,
          originalFileName: current.originalFileName,
          invoiceValue: extracted.valorTotal,
        });

        updatedItems[i] = {
          ...current,
          status,
          statusMessage,
          extractedData: extracted,
          generatedFileName,
          targetFolderPath: folderPath,
          destinationFilePath: `${folderPath}/${generatedFileName}`,
          isDuplicateInHistory: Boolean(dupMatch),
        };
      } catch (err: any) {
        console.error('Erro na análise:', err);
        updatedItems[i] = {
          ...current,
          status: 'ERRO',
          statusMessage: 'Falha ao ler o PDF: ' + (err.message || 'Erro desconhecido'),
        };
      }

      setAnalyzedCount(i + 1);
      setInvoiceItems([...updatedItems]);
    }

    // Garante nomes únicos dentro da mesma pasta
    const uniqueNames = resolveDuplicateFileNames(
      updatedItems.map((it) => ({
        id: it.id,
        targetFolderPath: it.targetFolderPath,
        generatedFileName: it.generatedFileName,
      }))
    );

    const finalized = updatedItems.map((it) => {
      const uniqueName = uniqueNames.get(it.id) || it.generatedFileName;
      return {
        ...it,
        generatedFileName: uniqueName,
        destinationFilePath: `${it.targetFolderPath}/${uniqueName}`,
      };
    });

    setInvoiceItems(finalized);
    setIsAnalyzing(false);
    setCurrentProcessingFile('');
  };

  const prepareItemsAndAnalyze = async (files: File[], autoAnalyze = true) => {
    const now = Date.now();
    const items: InvoiceItem[] = files.map((file, idx) => {
      const pdfStorageId = `pdf_${now}_${idx}_${Math.random().toString(36).substring(2, 7)}`;
      return {
        id: `inv-${now}-${idx}-${file.name.replace(/\W/g, '_')}`,
        file,
        originalFileName: file.name,
        originalFileSize: file.size,
        generatedFileName: file.name,
        targetFolderPath: 'Aguardando processamento',
        destinationFilePath: file.name,
        status: 'PENDENTE',
        statusMessage: 'Aguardando análise...',
        extractedData: null,
        pdfStorageId,
      };
    });

    setInvoiceItems(items);
    setExportSuccessMessage(null);

    // Salva PDFs originais em IndexedDB para visualização instantânea e pacote do contador
    Promise.all(
      items.map((it) => (it.pdfStorageId ? localStore.savePdf(it.pdfStorageId, it.file) : Promise.resolve()))
    ).catch((err) => console.warn('Aviso ao persistir PDF localmente:', err));

    if (autoAnalyze) {
      await runAnalysis(items);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const pdfs = Array.from(e.target.files).filter(
        (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
      );
      if (pdfs.length > 0) {
        setSourceDirHandle(null);
        setSourceFiles(pdfs);
        setSourceDirName(`${pdfs.length} arquivo(s) selecionado(s)`);
        void prepareItemsAndAnalyze(pdfs, true);
      }
      e.target.value = '';
    }
  };

  const handleFolderSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const allFiles = Array.from(e.target.files);
      const selectedPdfs: File[] = [];

      for (const file of allFiles) {
        if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
          const relPath = (file as any).webkitRelativePath || '';
          const parts = relPath.split('/');
          if (includeSubfolders || parts.length <= 2) {
            selectedPdfs.push(file);
          }
        }
      }

      if (selectedPdfs.length > 0) {
        setSourceDirHandle(null);
        setSourceFiles(selectedPdfs);
        const folderName =
          (allFiles[0] as any).webkitRelativePath?.split('/')[0] || 'Pasta Selecionada';
        setSourceDirName(folderName);
        void prepareItemsAndAnalyze(selectedPdfs, true);
      } else {
        alert('Nenhum arquivo PDF encontrado nesta pasta.');
      }
      e.target.value = '';
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const pdfs = Array.from(e.dataTransfer.files).filter(
        (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
      );
      if (pdfs.length > 0) {
        setSourceDirHandle(null);
        setSourceFiles(pdfs);
        setSourceDirName(`${pdfs.length} arquivo(s) arrastado(s)`);
        void prepareItemsAndAnalyze(pdfs, true);
      }
    }
  };

  const loadFromDirectoryHandle = async (dirHandle: any) => {
    setSourceDirHandle(dirHandle);
    setSourceDirName(dirHandle.name);
    setSavedSourceHandle(dirHandle);
    void localStore.saveDirHandle('last_source_dir', dirHandle);

    const pdfFiles = await collectPdfsFromDirectoryHandle(dirHandle, includeSubfolders);
    if (pdfFiles.length === 0) {
      alert(
        `Nenhum arquivo PDF encontrado na pasta "${dirHandle.name}"${
          includeSubfolders ? ' (nem nas subpastas)' : ''
        }.`
      );
      return;
    }

    setSourceFiles(pdfFiles);
    await prepareItemsAndAnalyze(pdfFiles, true);
  };

  const handlePickFolder = async () => {
    if ('showDirectoryPicker' in window) {
      try {
        const dirHandle = await (window as any).showDirectoryPicker({
          mode: 'readwrite',
        });
        await loadFromDirectoryHandle(dirHandle);
      } catch (err: any) {
        if (err.name !== 'AbortError') {
          folderInputRef.current?.click();
        }
      }
    } else {
      folderInputRef.current?.click();
    }
  };

  const handleReopenSavedFolder = async () => {
    if (!savedSourceHandle) return;
    try {
      let perm = await savedSourceHandle.queryPermission({ mode: 'readwrite' });
      if (perm !== 'granted') {
        perm = await savedSourceHandle.requestPermission({ mode: 'readwrite' });
      }
      if (perm === 'granted') {
        await loadFromDirectoryHandle(savedSourceHandle);
      } else {
        await handlePickFolder();
      }
    } catch {
      await handlePickFolder();
    }
  };

  const handlePickSeparateTargetFolder = async () => {
    if (!('showDirectoryPicker' in window)) {
      alert('Seu navegador não suporta seleção direta de pasta de destino. Será gerado um arquivo ZIP.');
      return;
    }
    try {
      const targetHandle = await (window as any).showDirectoryPicker({
        mode: 'readwrite',
      });
      setCustomTargetDirHandle(targetHandle);
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        console.warn('Erro ao escolher pasta de destino:', err);
      }
    }
  };

  const handleLoadSamples = async () => {
    setIsAnalyzing(true);
    setCurrentProcessingFile('Gerando notas sintéticas de teste...');
    try {
      const sampleFiles = await generateSampleInvoiceFiles();
      setSourceDirHandle(null);
      setSourceFiles(sampleFiles);
      setSourceDirName(`Notas de Demonstração (${sampleFiles.length} PDFs)`);
      await prepareItemsAndAnalyze(sampleFiles, true);
    } catch (e: any) {
      console.error(e);
      alert('Erro ao carregar exemplos: ' + e.message);
      setIsAnalyzing(false);
      setCurrentProcessingFile('');
    }
  };

  const handleRemoveItem = (id: string) => {
    setInvoiceItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSaveItemReview = (itemId: string, updatedData: any) => {
    const settings = db.getSettings();

    if (updatedData.registerNewClient && updatedData.cnpj) {
      db.addOrUpdateClient({
        cnpj: updatedData.cnpj,
        customName: updatedData.clientName,
        razaoSocial: updatedData.clientName,
      });
    }

    setInvoiceItems((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;

        const currentExtracted: ExtractedInvoiceData = item.extractedData || {
          numeroNota: 'S_N',
          dataEmissao: '-',
          anoEmissao: new Date().getFullYear().toString(),
          mesEmissao: String(new Date().getMonth() + 1).padStart(2, '0'),
          mesExtenso: `${String(new Date().getMonth() + 1).padStart(2, '0')} - COMPETÊNCIA`,
          valorTotal: 0,
          valorTotalFormatted: 'R$ 0,00',
          prestador: null,
          tomador: null,
          destinatario: null,
          emitente: null,
          allCnpjs: [],
          selectedClient: null,
          identificationMethod: 'CONFIRMACAO_MANUAL',
          diagnosticNotes: 'Criado via revisão manual',
          candidateClients: [],
          hasText: true,
          needsOcr: false,
          pageCount: 1,
          rawText: '',
          confidenceScore: 100,
        };

        const newExtracted: ExtractedInvoiceData = {
          ...currentExtracted,
          numeroNota: updatedData.manualNumber || currentExtracted.numeroNota,
          dataEmissao: updatedData.manualDate || currentExtracted.dataEmissao,
          valorTotal:
            updatedData.manualValue !== undefined
              ? updatedData.manualValue
              : currentExtracted.valorTotal,
          valorTotalFormatted:
            updatedData.manualValue !== undefined
              ? formatBRL(updatedData.manualValue)
              : currentExtracted.valorTotalFormatted,
          selectedClient: {
            cnpj: updatedData.cnpj || '00.000.000/0000-00',
            cleanCnpj: updatedData.cnpj.replace(/\D/g, ''),
            name: updatedData.clientName,
            isPreRegistered: true,
          },
          identificationMethod: 'CONFIRMACAO_MANUAL',
          diagnosticNotes: `Cliente "${updatedData.clientName}" confirmado manualmente.`,
          needsOcr: false,
        };

        const generatedFileName = generateInvoiceFileName(
          newExtracted,
          updatedData.clientName,
          settings.namingPattern
        );
        const { folderPath } = generateTargetFolderPath(
          newExtracted,
          settings,
          updatedData.clientName
        );

        const dupMatch = db.isDuplicateInvoice({
          invoiceNumber: newExtracted.numeroNota,
          cleanCnpj: newExtracted.selectedClient?.cleanCnpj,
          invoiceDate: newExtracted.dataEmissao,
          originalFileName: item.originalFileName,
          invoiceValue: newExtracted.valorTotal,
        });

        return {
          ...item,
          status: 'IDENTIFICADO',
          statusMessage: 'Revisado e confirmado',
          extractedData: newExtracted,
          generatedFileName,
          targetFolderPath: folderPath,
          destinationFilePath: `${folderPath}/${generatedFileName}`,
          isDuplicateInHistory: Boolean(dupMatch),
        };
      })
    );
  };

  const handleExecuteOrganization = async () => {
    if (invoiceItems.length === 0) return;

    setIsExporting(true);
    setExportSuccessMessage(null);

    const itemsToExport = invoiceItems.filter(
      (it) => it.status === 'IDENTIFICADO' || it.status === 'PROCESSADO'
    );

    if (itemsToExport.length === 0) {
      alert('Nenhuma nota pronta para organização. Revise os itens pendentes.');
      setIsExporting(false);
      return;
    }

    const activeTargetHandle = customTargetDirHandle || sourceDirHandle;

    const registerItemLocally = async (it: InvoiceItem) => {
      if (skipHistoryDuplicates && it.isDuplicateInHistory) {
        return false;
      }

      const clientName = it.extractedData?.selectedClient?.name || 'Cliente';
      const cnpj = it.extractedData?.selectedClient?.cnpj || '';
      const clean = it.extractedData?.selectedClient?.cleanCnpj || '';
      const val = it.extractedData?.valorTotal || 0;

      const pdfStorageId =
        it.pdfStorageId || `pdf_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      await localStore.savePdf(pdfStorageId, it.file);

      const settings = db.getSettings();
      if (
        settings.autoRegisterNewClients &&
        clean &&
        clean.length === 14 &&
        clean !== '00000000000000'
      ) {
        db.addOrUpdateClient({
          cnpj,
          customName: clientName,
          razaoSocial: clientName,
        });
      }

      db.addHistoryRecord({
        originalFileName: it.originalFileName,
        generatedFileName: it.generatedFileName,
        clientName,
        cnpj,
        cleanCnpj: clean,
        invoiceNumber: it.extractedData?.numeroNota || 'S_N',
        invoiceDate: it.extractedData?.dataEmissao || '-',
        invoiceValue: val,
        invoiceValueFormatted: it.extractedData?.valorTotalFormatted || 'R$ 0,00',
        targetPath: it.destinationFilePath,
        storedFilePath: it.destinationFilePath,
        storageProvider: 'local',
        hasOriginalPdf: true,
        pdfStorageId,
        status: 'PROCESSADO',
        identificationMethod:
          it.extractedData?.identificationMethod || 'IDENTIFICACAO_AUTOMATICA',
        diagnosticSummary: it.extractedData?.diagnosticNotes || 'Organizado no sistema',
        rawTextSnippet: it.extractedData?.rawText?.slice(0, 2000),
      });

      if (clean) {
        db.incrementClientStats(clean, val);
      }
      return true;
    };

    try {
      let registeredCount = 0;
      let skippedDuplicates = 0;

      if (activeTargetHandle) {
        const result = await saveOrganizedFilesToDirectoryHandle(
          activeTargetHandle,
          itemsToExport.map((it) => ({
            file: it.file,
            targetFolderPath: it.targetFolderPath,
            finalFileName: it.generatedFileName,
            originalFileName: it.originalFileName,
          })),
          undefined,
          {
            removeRootOriginalAfterOrganize: organizeMode === 'move',
            sourceDirHandle: sourceDirHandle || activeTargetHandle,
          }
        );

        for (const it of itemsToExport) {
          const added = await registerItemLocally(it);
          if (added) registeredCount++;
          else skippedDuplicates++;
        }

        const modeDesc =
          organizeMode === 'move' ? 'movidas para as subpastas' : 'organizadas em subpastas';
        const dupNote =
          skippedDuplicates > 0
            ? ` (${skippedDuplicates} já estavam no histórico e não foram duplicadas)`
            : '';

        setExportSuccessMessage(
          `Concluído! ${result.successCount} nota(s) ${modeDesc} em "${activeTargetHandle.name}".${dupNote}`
        );
      } else {
        const zipBlob = await createOrganizedZipArchive(
          itemsToExport.map((it) => ({
            file: it.file,
            targetFolderPath: it.targetFolderPath,
            finalFileName: it.generatedFileName,
          }))
        );
        triggerBlobDownload(
          zipBlob,
          `notas_organizadas_${new Date().toISOString().slice(0, 10)}.zip`
        );

        for (const it of itemsToExport) {
          const added = await registerItemLocally(it);
          if (added) registeredCount++;
          else skippedDuplicates++;
        }

        const dupNote =
          skippedDuplicates > 0
            ? ` (${skippedDuplicates} já no histórico não duplicadas)`
            : '';
        setExportSuccessMessage(
          `ZIP gerado com ${itemsToExport.length} nota(s) e ${registeredCount} registrada(s) no histórico.${dupNote}`
        );
      }

      setInvoiceItems((prev) =>
        prev.map((item) => {
          if (itemsToExport.some((exp) => exp.id === item.id)) {
            return { ...item, status: 'PROCESSADO', statusMessage: 'Organizado na subpasta' };
          }
          return item;
        })
      );

      onProcessingCompleted();
    } catch (err: any) {
      console.error('Erro na exportação:', err);
      alert('Erro ao organizar arquivos: ' + err.message);
    } finally {
      setIsExporting(false);
    }
  };

  const pendingReviewItems = invoiceItems.filter(
    (item) => item.status === 'REVISAR' || item.status === 'PENDENTE'
  );
  const readyCount = invoiceItems.filter(
    (item) => item.status === 'IDENTIFICADO' || item.status === 'PROCESSADO'
  ).length;
  const duplicateCount = invoiceItems.filter((item) => item.isDuplicateInHistory).length;
  const batchTotalValue = invoiceItems.reduce(
    (sum, item) => sum + (item.extractedData?.valorTotal || 0),
    0
  );

  const folderTree = useMemo(() => buildFolderTree(invoiceItems), [invoiceItems]);

  const toggleFolderNode = (fullPath: string) => {
    setExpandedFolders((prev) => ({ ...prev, [fullPath]: prev[fullPath] === false }));
  };

  const renderTreeNode = (node: TreeFolderNode, depth = 0) => {
    const childFolders = Array.from(node.children.values()).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
    const isExpanded = expandedFolders[node.fullPath] !== false;

    return (
      <div key={node.fullPath || 'root'} className="space-y-1">
        {depth > 0 && (
          <button
            type="button"
            onClick={() => toggleFolderNode(node.fullPath)}
            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800/70 text-left transition-colors cursor-pointer"
            style={{ paddingLeft: `${depth * 14 + 8}px` }}
          >
            <div className="flex items-center gap-2 min-w-0">
              {isExpanded ? (
                <ChevronDown className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              )}
              <FolderOpen className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate font-mono">
                {node.name}
              </span>
            </div>
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums shrink-0 ml-2">
              {formatBRL(node.totalValue)}
            </span>
          </button>
        )}

        {isExpanded && (
          <div className="space-y-0.5">
            {childFolders.map((child) => renderTreeNode(child, depth + 1))}
            {node.files.map((fileItem) => (
              <div
                key={fileItem.id}
                className="flex items-center justify-between py-1.5 pr-3 rounded-lg hover:bg-zinc-50 dark:hover:bg-zinc-800/40 text-xs"
                style={{ paddingLeft: `${(depth + 1) * 14 + 12}px` }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  <span className="font-mono text-[11px] text-zinc-700 dark:text-zinc-300 truncate">
                    {fileItem.generatedFileName}
                  </span>
                  {fileItem.isDuplicateInHistory && (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 shrink-0">
                      Já no histórico
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3 shrink-0 ml-2">
                  <span className="text-[11px] text-zinc-500 tabular-nums">
                    {fileItem.extractedData?.valorTotalFormatted || '-'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedPdfToView(fileItem)}
                    className="text-[11px] text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 cursor-pointer"
                  >
                    PDF
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'PROCESSADO':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            Organizada
          </span>
        );
      case 'IDENTIFICADO':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium bg-zinc-100 text-zinc-800 border border-zinc-200 dark:bg-zinc-800 dark:text-zinc-200 dark:border-zinc-700">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            Pronta
          </span>
        );
      case 'REVISAR':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
            Revisar
          </span>
        );
      case 'ERRO':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium bg-rose-50 text-rose-700 border border-rose-200/80 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
            Erro
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium text-zinc-500 bg-zinc-100 dark:bg-zinc-800">
            <span className="w-1.5 h-1.5 rounded-full bg-zinc-400" />
            Pendente
          </span>
        );
    }
  };

  const activeTargetHandle = customTargetDirHandle || sourceDirHandle;
  const activeTargetLabel = customTargetDirHandle
    ? `Pasta separada: ${customTargetDirHandle.name}`
    : sourceDirHandle
    ? `Subpastas em "${sourceDirHandle.name}"`
    : 'Download em pacote .ZIP';

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-5 text-zinc-900 dark:text-zinc-100">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Importar Nota Fiscal
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Selecione a pasta do Mac com suas notas em PDF para ler, renomear e organizar automaticamente por mês e cliente.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {savedSourceHandle && (
            <button
              type="button"
              id="btn-reopen-last-folder"
              onClick={handleReopenSavedFolder}
              disabled={isAnalyzing || isExporting}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer disabled:opacity-40"
            >
              <RotateCcw className="w-3.5 h-3.5 text-zinc-500" />
              <span className="max-w-[160px] truncate">Reabrir: {savedSourceHandle.name}</span>
            </button>
          )}

          {invoiceItems.length > 0 && (
            <button
              id="btn-clear-staging-invoices"
              onClick={() => {
                setSourceFiles([]);
                setInvoiceItems([]);
                setSourceDirName('');
                setSourceDirHandle(null);
                setAnalyzedCount(0);
                setTotalToAnalyze(0);
                setCurrentProcessingFile('');
                setExportSuccessMessage(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-rose-700 dark:hover:text-rose-400 bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Limpar</span>
            </button>
          )}

          <button
            id="btn-load-sample-invoices"
            onClick={handleLoadSamples}
            disabled={isAnalyzing || isExporting}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:text-zinc-950 dark:hover:text-white bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer disabled:opacity-40"
          >
            <Sparkles className="w-3.5 h-3.5 text-zinc-500" />
            <span>Exemplos</span>
          </button>
        </div>
      </div>

      {/* 3-Step Horizontal Bar */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {/* Passo 1 */}
        <div
          onClick={handlePickFolder}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={handleDrop}
          className={`p-4 rounded-xl border transition-colors cursor-pointer flex flex-col justify-between gap-3 ${
            isDragOver
              ? 'border-zinc-900 dark:border-zinc-200 bg-zinc-100/80 dark:bg-zinc-800/60'
              : 'border-[#E6E6E1] dark:border-[#262930] bg-white dark:bg-[#16181D] hover:border-zinc-400 dark:hover:border-zinc-600'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              1. Origem dos PDFs
            </span>
            <FolderOpen className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
          </div>

          <div>
            <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 block truncate">
              {sourceFiles.length > 0 ? sourceDirName : 'Selecionar pasta do Mac'}
            </span>
            <span className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 block">
              {sourceFiles.length > 0
                ? `${sourceFiles.length} PDF(s) • ${formatBRL(batchTotalValue)}`
                : 'Clique para escolher a pasta ou arraste arquivos'}
            </span>
          </div>

          <div className="flex items-center gap-2 pt-1" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={handlePickFolder}
              className="text-[11px] font-medium px-2.5 py-1 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700 cursor-pointer"
            >
              Pasta
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="text-[11px] font-medium px-2.5 py-1 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700 cursor-pointer"
            >
              PDFs avulsos
            </button>
          </div>
        </div>

        {/* Passo 2 */}
        <div className="p-4 rounded-xl border border-[#E6E6E1] dark:border-[#262930] bg-white dark:bg-[#16181D] flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              2. Leitura & Revisão
            </span>
            <FileCheck2 className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
          </div>

          <div className="text-xs text-zinc-600 dark:text-zinc-400">
            {invoiceItems.length === 0 ? (
              'A leitura inicia automaticamente ao carregar a pasta.'
            ) : pendingReviewItems.length > 0 ? (
              <span>
                <strong className="text-amber-700 dark:text-amber-400">{pendingReviewItems.length} pendente(s)</strong> de confirmação manual.
              </span>
            ) : (
              <span>
                <strong className="text-emerald-700 dark:text-emerald-400">{readyCount} nota(s)</strong> prontas para organizar.
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              id="btn-analyze-invoices"
              disabled={invoiceItems.length === 0 || isAnalyzing}
              onClick={() => runAnalysis(invoiceItems)}
              className="flex-1 py-2 px-3 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-900 dark:text-zinc-100 disabled:opacity-40 text-xs font-medium transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {isAnalyzing ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Lendo ({analyzedCount}/{totalToAnalyze})</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  <span>{analyzedCount > 0 ? 'Reanalisar' : 'Analisar'}</span>
                </>
              )}
            </button>

            {pendingReviewItems.length > 0 && !isAnalyzing && (
              <button
                id="btn-open-review-modal"
                type="button"
                onClick={() => setReviewModalOpen(true)}
                className="py-2 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium transition-colors cursor-pointer"
              >
                Revisar ({pendingReviewItems.length})
              </button>
            )}
          </div>
        </div>

        {/* Passo 3 */}
        <div className="p-4 rounded-xl border border-[#E6E6E1] dark:border-[#262930] bg-white dark:bg-[#16181D] flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              3. Criar Pastas
            </span>
            <Archive className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
          </div>

          <div className="text-xs text-zinc-600 dark:text-zinc-400 truncate" title={activeTargetLabel}>
            Destino: <strong className="text-zinc-900 dark:text-zinc-100 font-medium">{activeTargetLabel}</strong>
          </div>

          <button
            id="btn-execute-organize"
            disabled={readyCount === 0 || isExporting || isAnalyzing}
            onClick={handleExecuteOrganization}
            className="w-full py-2 px-3 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-950 disabled:opacity-35 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {isExporting ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Organizando...</span>
              </>
            ) : (
              <>
                <Archive className="w-3.5 h-3.5" />
                <span>
                  {activeTargetHandle
                    ? `Organizar no Mac (${readyCount})`
                    : `Baixar ZIP Organizado (${readyCount})`}
                </span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Opções de Organização no Mac */}
      <div className="p-3.5 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-1.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg">
            <button
              type="button"
              onClick={() => setOrganizeMode('copy')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                organizeMode === 'copy'
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <Copy className="w-3 h-3" />
              <span>Copiar (preservar raiz)</span>
            </button>
            <button
              type="button"
              onClick={() => setOrganizeMode('move')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                organizeMode === 'move'
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <MoveRight className="w-3 h-3" />
              <span>Mover para subpastas</span>
            </button>
          </div>

          <label className="inline-flex items-center gap-2 text-zinc-600 dark:text-zinc-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeSubfolders}
              onChange={(e) => setIncludeSubfolders(e.target.checked)}
              className="rounded border-zinc-300 dark:border-zinc-700 text-zinc-900 cursor-pointer"
            />
            <span>Ler subpastas existentes</span>
          </label>

          <label className="inline-flex items-center gap-2 text-zinc-600 dark:text-zinc-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={skipHistoryDuplicates}
              onChange={(e) => setSkipHistoryDuplicates(e.target.checked)}
              className="rounded border-zinc-300 dark:border-zinc-700 text-zinc-900 cursor-pointer"
            />
            <span>Evitar duplicar no histórico</span>
          </label>
        </div>

        <div className="flex items-center gap-2">
          {customTargetDirHandle && (
            <button
              type="button"
              onClick={() => setCustomTargetDirHandle(null)}
              className="text-[11px] text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 underline cursor-pointer"
            >
              Usar pasta de origem
            </button>
          )}
          <button
            type="button"
            onClick={handlePickSeparateTargetFolder}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            <span>
              {customTargetDirHandle ? `Destino: ${customTargetDirHandle.name}` : 'Outro destino'}
            </span>
          </button>
        </div>
      </div>

      <input
        type="file"
        ref={folderInputRef}
        {...({ webkitdirectory: '', directory: '' } as any)}
        multiple
        onChange={handleFolderSelect}
        className="hidden"
      />
      <input
        type="file"
        ref={fileInputRef}
        multiple
        accept=".pdf,application/pdf"
        onChange={handleFileSelect}
        className="hidden"
      />

      {/* Barra de Progresso Durante Análise */}
      {isAnalyzing && (
        <div className="p-3.5 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-zinc-800 dark:text-zinc-200">
              Lendo {analyzedCount} de {totalToAnalyze} nota(s)...
            </span>
            <span className="text-zinc-500 font-mono text-[11px] truncate max-w-xs">
              {currentProcessingFile}
            </span>
          </div>
          <div className="w-full h-1.5 bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-zinc-900 dark:bg-zinc-100 transition-all duration-200"
              style={{
                width: `${(analyzedCount / Math.max(1, totalToAnalyze)) * 100}%`,
              }}
            />
          </div>
        </div>
      )}

      {/* Feedback de Sucesso */}
      {exportSuccessMessage && (
        <div className="p-3.5 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 flex items-center justify-between text-xs text-emerald-900 dark:text-emerald-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="font-medium">{exportSuccessMessage}</span>
          </div>
          <button
            onClick={() => setExportSuccessMessage(null)}
            className="text-emerald-700 dark:text-emerald-300 hover:underline text-[11px] cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Alerta de Revisão / Duplicatas */}
      {(pendingReviewItems.length > 0 || duplicateCount > 0) && !isAnalyzing && (
        <div className="flex flex-col sm:flex-row gap-2.5">
          {pendingReviewItems.length > 0 && (
            <div className="flex-1 p-3 rounded-xl bg-amber-50/80 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-800/60 flex items-center justify-between text-xs text-amber-950 dark:text-amber-200">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>
                  <strong>{pendingReviewItems.length} nota(s)</strong> aguardando confirmação de cliente ou valor.
                </span>
              </div>
              <button
                onClick={() => setReviewModalOpen(true)}
                className="px-2.5 py-1 rounded-md text-xs font-medium bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 cursor-pointer shrink-0"
              >
                Revisar
              </button>
            </div>
          )}

          {duplicateCount > 0 && (
            <div className="p-3 rounded-xl bg-zinc-100/80 dark:bg-zinc-800/60 border border-[#E6E6E1] dark:border-[#262930] flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300">
              <Check className="w-4 h-4 text-zinc-500 shrink-0" />
              <span>
                <strong>{duplicateCount}</strong> já registrada(s) no histórico financeiro.
              </span>
            </div>
          )}
        </div>
      )}

      {/* Lista ou Árvore de Pastas */}
      <div className="bg-white dark:bg-[#16181D] rounded-xl border border-[#E6E6E1] dark:border-[#262930] overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="px-4 py-3 border-b border-[#E6E6E1] dark:border-[#262930] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              Arquivos Carregados
            </span>
            <span className="text-xs text-zinc-500 tabular-nums">({invoiceItems.length})</span>
            {batchTotalValue > 0 && (
              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 tabular-nums ml-2">
                Total: {formatBRL(batchTotalValue)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg">
            <button
              type="button"
              id="btn-view-mode-table"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>Tabela</span>
            </button>
            <button
              type="button"
              id="btn-view-mode-tree"
              onClick={() => setViewMode('tree')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                viewMode === 'tree'
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <FolderTree className="w-3.5 h-3.5" />
              <span>Árvore de Pastas</span>
            </button>
          </div>
        </div>

        {invoiceItems.length === 0 ? (
          <div className="py-12 px-4 text-center text-zinc-500">
            <FileText className="w-6 h-6 mx-auto mb-2 opacity-30" />
            <p className="font-medium text-xs text-zinc-700 dark:text-zinc-300">
              Nenhuma nota carregada
            </p>
            <p className="text-[11px] mt-0.5 text-zinc-500">
              Selecione a pasta com seus PDFs no Passo 1 ou clique em &quot;Exemplos&quot;.
            </p>
          </div>
        ) : viewMode === 'tree' ? (
          <div className="p-4 max-h-[540px] overflow-y-auto">
            <div className="text-[11px] text-zinc-500 mb-2 flex items-center gap-1.5">
              <FolderTree className="w-3.5 h-3.5" />
              <span>Estrutura que será criada no destino ({activeTargetLabel}):</span>
            </div>
            {renderTreeNode(folderTree, 0)}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF9F7] dark:bg-[#1B1E24] border-b border-[#E6E6E1] dark:border-[#262930] text-zinc-500 dark:text-zinc-400 font-medium uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-2.5 px-3">Arquivo</th>
                  <th className="py-2.5 px-3">Subpasta Prevista</th>
                  <th className="py-2.5 px-3">Cliente</th>
                  <th className="py-2.5 px-2.5">NF</th>
                  <th className="py-2.5 px-2.5">Emissão</th>
                  <th className="py-2.5 px-2.5 text-right">Valor</th>
                  <th className="py-2.5 px-2.5">Status</th>
                  <th className="py-2.5 px-3 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEFEA] dark:divide-[#23262E]">
                {invoiceItems.map((item) => {
                  const clientName =
                    item.extractedData?.selectedClient?.name || 'Aguardando leitura';
                  const num = item.extractedData?.numeroNota || '-';
                  const data = item.extractedData?.dataEmissao || '-';
                  const valor = item.extractedData?.valorTotalFormatted || '-';

                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/35 transition-colors"
                    >
                      <td className="py-2.5 px-3 max-w-[140px]">
                        <span
                          className="font-medium text-zinc-900 dark:text-zinc-100 block truncate"
                          title={item.originalFileName}
                        >
                          {item.originalFileName}
                        </span>
                        {item.isDuplicateInHistory && (
                          <span className="text-[10px] text-zinc-500">Já no histórico</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 max-w-[155px]">
                        <span
                          className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 block truncate"
                          title={item.destinationFilePath}
                        >
                          {item.targetFolderPath}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 max-w-[135px]">
                        <span className="font-medium text-zinc-800 dark:text-zinc-200 block truncate">
                          {clientName}
                        </span>
                      </td>
                      <td className="py-2.5 px-2.5 font-mono text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                        {num}
                      </td>
                      <td className="py-2.5 px-2.5 text-zinc-600 dark:text-zinc-400 font-mono text-[11px] tabular-nums whitespace-nowrap">
                        {data}
                      </td>
                      <td
                        className={`py-2.5 px-2.5 text-right font-medium tabular-nums whitespace-nowrap ${
                          item.extractedData &&
                          (!item.extractedData.valorTotal || item.extractedData.valorTotal <= 0)
                            ? 'text-amber-700 dark:text-amber-400 font-semibold'
                            : 'text-zinc-900 dark:text-zinc-100'
                        }`}
                      >
                        {valor}
                      </td>
                      <td className="py-2.5 px-2.5 whitespace-nowrap">{getStatusBadge(item.status)}</td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            id={`btn-view-pdf-proc-${item.id}`}
                            onClick={() => setSelectedPdfToView(item)}
                            className="px-2 py-1 rounded-md text-[11px] font-medium text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors inline-flex items-center gap-1 cursor-pointer"
                            title="Visualizar PDF"
                          >
                            <FileText className="w-3 h-3" /> PDF
                          </button>
                          <button
                            id={`btn-view-detail-${item.id}`}
                            onClick={() => setSelectedDetailItem(item)}
                            className="px-2 py-1 rounded-md text-[11px] font-medium text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" /> Detalhes
                          </button>
                          <button
                            id={`btn-remove-item-${item.id}`}
                            onClick={() => handleRemoveItem(item.id)}
                            className="p-1 rounded-md text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                            title="Remover nota"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Review Modal */}
      {reviewModalOpen && (
        <ReviewModal
          pendingItems={pendingReviewItems}
          onClose={() => setReviewModalOpen(false)}
          onSaveItemReview={handleSaveItemReview}
        />
      )}

      {/* Details Modal */}
      {selectedDetailItem && (
        <InvoiceDetailModal
          item={selectedDetailItem}
          onClose={() => setSelectedDetailItem(null)}
        />
      )}

      {/* PDF Viewer */}
      {selectedPdfToView && (
        <PdfViewerModal
          item={selectedPdfToView}
          onClose={() => setSelectedPdfToView(null)}
        />
      )}
    </div>
  );
};
