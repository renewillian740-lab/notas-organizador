import { ExtractedInvoiceData, AppSettings, HistoryRecord } from '../types';
import { MonthlyGroup } from '../utils/monthUtils';
import { localStore } from './localStore';

/**
 * Remove caracteres inválidos para nomes de arquivos e pastas no Windows, macOS e Linux.
 */
export function sanitizeFileSystemName(name: string): string {
  if (!name) return 'INDEFINIDO';

  let sanitized = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // remove acentos para compatibilidade máxima
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_') // caracteres proibidos
    .replace(/\s+/g, '_') // substitui múltiplos espaços por underscore
    .replace(/_{2,}/g, '_') // remove underscores duplicados
    .trim();

  if (sanitized.length > 80) {
    sanitized = sanitized.substring(0, 80);
  }

  return sanitized.replace(/^_+|_+$/g, '') || 'INDEFINIDO';
}

/**
 * Gera o nome de arquivo padronizado usando o padrão configurado
 * (padrão oficial: NF_[NUMERO]_[CLIENTE]_[VALOR]_[DATA].pdf).
 */
export function generateInvoiceFileName(
  data: ExtractedInvoiceData,
  clientOverrideName?: string,
  namingPattern?: string
): string {
  const numero = sanitizeFileSystemName(data.numeroNota || 'S_N');

  const rawClientName = clientOverrideName || data.selectedClient?.name || 'CLIENTE_NAO_IDENTIFICADO';
  const cliente = sanitizeFileSystemName(rawClientName);

  const valorStr =
    data.valorTotal !== null && data.valorTotal !== undefined
      ? `R$${data.valorTotal.toFixed(2).replace('.', ',')}`
      : 'R$0,00';
  const valor = sanitizeFileSystemName(valorStr);

  const dataFormatada = (data.dataEmissao || '01-01-2026').replace(/\//g, '-');
  const dataClean = sanitizeFileSystemName(dataFormatada);
  const ano = sanitizeFileSystemName(data.anoEmissao || '2026');
  const mes = sanitizeFileSystemName(data.mesEmissao || '01');

  const pattern = (namingPattern || 'NF_[NUMERO]_[CLIENTE]_[VALOR]_[DATA].pdf').trim();

  const resolved = pattern
    .replace(/\[NUMERO\]/gi, numero)
    .replace(/\[CLIENTE\]/gi, cliente)
    .replace(/\[VALOR\]/gi, valor)
    .replace(/\[DATA\]/gi, dataClean)
    .replace(/\[ANO\]/gi, ano)
    .replace(/\[MES\]/gi, mes);

  const withExt = resolved.toLowerCase().endsWith('.pdf') ? resolved : `${resolved}.pdf`;
  return withExt.replace(/_{2,}/g, '_');
}

/**
 * Gera a estrutura de pastas de destino conforme configuração do usuário.
 */
export function generateTargetFolderPath(
  data: ExtractedInvoiceData,
  settings: AppSettings,
  clientOverrideName?: string
): { folderPath: string; clientFolder: string } {
  const ano = sanitizeFileSystemName(data.anoEmissao || '2026');
  const mesExtenso = sanitizeFileSystemName(data.mesExtenso || '01_-_JANEIRO');

  const rawClientName = clientOverrideName || data.selectedClient?.name || 'CLIENTES_REVISAO';
  const cliente = sanitizeFileSystemName(rawClientName);

  let folderPath = '';
  switch (settings.folderStructure) {
    case 'MES_CLIENTE':
      folderPath = `${mesExtenso}/${cliente}`;
      break;
    case 'CLIENTE_MES':
      folderPath = `${cliente}/${mesExtenso}`;
      break;
    case 'CLIENTE_DIRETO':
      folderPath = `${cliente}`;
      break;
    case 'ANO_MES_CLIENTE':
      folderPath = `${ano}/${mesExtenso}/${cliente}`;
      break;
    case 'CLIENTE_ANO_MES':
      folderPath = `${cliente}/${ano}/${mesExtenso}`;
      break;
    case 'ANO_CLIENTE':
      folderPath = `${ano}/${cliente}`;
      break;
    default:
      folderPath = `${mesExtenso}/${cliente}`;
  }

  return { folderPath, clientFolder: cliente };
}

/**
 * Garante unicidade dos nomes em um conjunto de arquivos, adicionando _01, _02 se duplicados
 */
export function resolveDuplicateFileNames(
  items: Array<{ id: string; targetFolderPath: string; generatedFileName: string }>
): Map<string, string> {
  const resolvedMap = new Map<string, string>();
  const pathUsageCount = new Map<string, number>();

  for (const item of items) {
    const fullRelativePath = `${item.targetFolderPath}/${item.generatedFileName}`;
    const count = pathUsageCount.get(fullRelativePath) || 0;

    if (count === 0) {
      resolvedMap.set(item.id, item.generatedFileName);
      pathUsageCount.set(fullRelativePath, 1);
    } else {
      pathUsageCount.set(fullRelativePath, count + 1);
      const extIndex = item.generatedFileName.lastIndexOf('.');
      const baseName = extIndex !== -1 ? item.generatedFileName.substring(0, extIndex) : item.generatedFileName;
      const extension = extIndex !== -1 ? item.generatedFileName.substring(extIndex) : '.pdf';

      const suffix = String(count).padStart(2, '0');
      const uniqueFileName = `${baseName}_${suffix}${extension}`;
      resolvedMap.set(item.id, uniqueFileName);
    }
  }

  return resolvedMap;
}

/**
 * Coleta arquivos PDF de um FileSystemDirectoryHandle (raiz ou recursivo).
 */
export async function collectPdfsFromDirectoryHandle(
  dirHandle: any,
  includeSubfolders = false
): Promise<File[]> {
  const pdfFiles: File[] = [];

  async function walk(currentHandle: any) {
    for await (const entry of currentHandle.values()) {
      if (entry.kind === 'file' && entry.name.toLowerCase().endsWith('.pdf')) {
        const file = await entry.getFile();
        pdfFiles.push(file);
      } else if (includeSubfolders && entry.kind === 'directory') {
        await walk(entry);
      }
    }
  }

  await walk(dirHandle);
  return pdfFiles;
}

/**
 * Dispara o download no navegador de um Blob qualquer.
 */
export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Cria um arquivo ZIP contendo toda a árvore de diretórios organizada.
 * Preserva os originais intactos e empacota cópias organizadas.
 */
export async function createOrganizedZipArchive(
  items: Array<{
    file: File;
    targetFolderPath: string;
    finalFileName: string;
  }>
): Promise<Blob> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();

  for (const item of items) {
    const fileArrayBuffer = await item.file.arrayBuffer();
    const cleanFolderPath = item.targetFolderPath.replace(/^\/+|\/+$/g, '');
    const zipPath = `${cleanFolderPath}/${item.finalFileName}`;

    zip.file(zipPath, fileArrayBuffer);
  }

  return await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}

/**
 * Gera o Pacote do Contador (.ZIP) para uma competência mensal:
 * - Resumo_Fiscal_<MES>.csv (UTF-8 com BOM)
 * - PDFs/<arquivo_renomeado>.pdf (todos os PDFs disponíveis no IndexedDB local)
 */
export async function createAccountantPackageZip(
  group: MonthlyGroup,
  taxRate: number
): Promise<{ blob: Blob; includedPdfs: number; totalRecords: number }> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();

  const records = group.records.filter((r) => r.status !== 'ERRO');
  const headers = [
    'Competencia',
    'Numero NF',
    'Data Emissao',
    'Cliente (Tomador)',
    'CNPJ',
    'Valor NF (R$)',
    `Imposto Estimado (${taxRate.toFixed(1)}%)`,
    'Recebido',
    'Arquivo Padronizado',
  ];

  let totalRevenue = 0;
  let totalTax = 0;

  const rows = records.map((r) => {
    const val = typeof r.invoiceValue === 'number' && !isNaN(r.invoiceValue) ? r.invoiceValue : 0;
    const tax = val * (taxRate / 100);
    totalRevenue += val;
    totalTax += tax;

    return [
      `"${group.label}"`,
      `"${r.invoiceNumber || 'S/N'}"`,
      `"${r.invoiceDate || ''}"`,
      `"${(r.clientName || 'Cliente').replace(/"/g, '""')}"`,
      `"${r.cnpj || ''}"`,
      val.toFixed(2).replace('.', ','),
      tax.toFixed(2).replace('.', ','),
      `"${r.isPaid ? 'Sim' : 'Em aberto'}"`,
      `"${(r.generatedFileName || r.originalFileName).replace(/"/g, '""')}"`,
    ].join(';');
  });

  const summaryRows = [
    '',
    'RESUMO DO PERIODO;',
    `Competencia;${group.label}`,
    `Quantidade de Notas;${records.length}`,
    `Faturamento Bruto;${totalRevenue.toFixed(2).replace('.', ',')}`,
    `Aliquota Aplicada (%);${taxRate.toFixed(2).replace('.', ',')}`,
    `Imposto Estimado (DAS);${totalTax.toFixed(2).replace('.', ',')}`,
    `Sobra Liquida Estimada;${(totalRevenue - totalTax).toFixed(2).replace('.', ',')}`,
  ];

  const csvContent = '\uFEFF' + [headers.join(';'), ...rows, ...summaryRows].join('\r\n');
  const safeKey = group.monthKey.replace(/[^a-zA-Z0-9_-]/g, '_');
  zip.file(`Resumo_Fiscal_${safeKey}.csv`, csvContent);

  let includedPdfs = 0;
  for (const rec of records) {
    const storageKey = rec.pdfStorageId || rec.id;
    const pdfBlob = await localStore.getPdf(storageKey);
    if (pdfBlob) {
      const pdfName = sanitizeFileSystemName(rec.generatedFileName || rec.originalFileName);
      const finalName = pdfName.toLowerCase().endsWith('.pdf') ? pdfName : `${pdfName}.pdf`;
      zip.file(`PDFs/${finalName}`, await pdfBlob.arrayBuffer());
      includedPdfs++;
    }
  }

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  return { blob, includedPdfs, totalRecords: records.length };
}

/**
 * Gravação direta no disco via File System Access API nativa do navegador (Chromium/Edge/Mac/Linux/Windows).
 * Por padrão cria cópias organizadas nas subpastas, mantendo originais preservados (ou move da raiz se solicitado).
 */
export async function saveOrganizedFilesToDirectoryHandle(
  targetDirHandle: any,
  items: Array<{
    file: File;
    targetFolderPath: string;
    finalFileName: string;
    originalFileName?: string;
  }>,
  onProgress?: (current: number, total: number, currentFileName: string) => void,
  options?: { removeRootOriginalAfterOrganize?: boolean; sourceDirHandle?: any }
): Promise<{ successCount: number; errorCount: number }> {
  let successCount = 0;
  let errorCount = 0;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (onProgress) {
      onProgress(i + 1, items.length, item.finalFileName);
    }

    try {
      const folderSegments = item.targetFolderPath.split('/').filter(Boolean);
      let currentDir = targetDirHandle;

      for (const segment of folderSegments) {
        currentDir = await currentDir.getDirectoryHandle(segment, { create: true });
      }

      const fileHandle = await currentDir.getFileHandle(item.finalFileName, { create: true });
      const writable = await fileHandle.createWritable();
      const arrayBuffer = await item.file.arrayBuffer();
      await writable.write(arrayBuffer);
      await writable.close();

      if (options?.removeRootOriginalAfterOrganize && item.originalFileName) {
        const dirToClean = options.sourceDirHandle || targetDirHandle;
        try {
          await dirToClean.removeEntry(item.originalFileName);
        } catch (removeErr) {
          console.warn(`Não foi possível remover da raiz: ${item.originalFileName}`, removeErr);
        }
      }

      successCount++;
    } catch (err) {
      console.error(`Erro ao gravar cópia de ${item.finalFileName}:`, err);
      errorCount++;
    }
  }

  return { successCount, errorCount };
}
