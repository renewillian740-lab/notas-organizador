import React, { useState } from 'react';
import {
  X,
  FileText,
  Building2,
  Hash,
  ShieldCheck,
  FileCode,
  Eye,
  CheckCircle2,
  HardDrive,
} from 'lucide-react';
import { InvoiceItem, HistoryRecord } from '../types';
import { PdfViewerModal } from './PdfViewerModal';

interface InvoiceDetailModalProps {
  item: InvoiceItem | HistoryRecord | null;
  onClose: () => void;
}

export const InvoiceDetailModal: React.FC<InvoiceDetailModalProps> = ({ item, onClose }) => {
  const [activeTab, setActiveTab] = useState<'details' | 'rawText'>('details');
  const [showPdfViewer, setShowPdfViewer] = useState(false);

  if (!item) return null;

  const isInvoiceItem = 'file' in item;
  const originalFileName = item.originalFileName;
  const generatedFileName = item.generatedFileName;

  let clientName = '';
  let cnpj = '';
  let numeroNota = '';
  let dataEmissao = '';
  let valorFormatted = '';
  let method = '';
  let diagnosticNotes = '';
  let prestadorStr = 'Não detectado';
  let tomadorStr = 'Não detectado';
  let rawText = '';

  if (isInvoiceItem) {
    const inv = item as InvoiceItem;
    clientName = inv.extractedData?.selectedClient?.name || 'Não identificado';
    cnpj = inv.extractedData?.selectedClient?.cnpj || '-';
    numeroNota = inv.extractedData?.numeroNota || 'S_N';
    dataEmissao = inv.extractedData?.dataEmissao || '-';
    valorFormatted = inv.extractedData?.valorTotalFormatted || 'R$ 0,00';
    method = inv.extractedData?.identificationMethod || 'NAO_IDENTIFICADO';
    diagnosticNotes = inv.extractedData?.diagnosticNotes || '';

    if (inv.extractedData?.prestador) {
      prestadorStr = `${inv.extractedData.prestador.razaoSocial || 'Prestador'} (CNPJ: ${inv.extractedData.prestador.cnpj})`;
    }
    if (inv.extractedData?.tomador) {
      tomadorStr = `${inv.extractedData.tomador.razaoSocial || 'Tomador'} (CNPJ: ${inv.extractedData.tomador.cnpj})`;
    } else if (inv.extractedData?.destinatario) {
      tomadorStr = `${inv.extractedData.destinatario.razaoSocial || 'Destinatário'} (CNPJ: ${inv.extractedData.destinatario.cnpj})`;
    }
    rawText = inv.extractedData?.rawText || '';
  } else {
    const hist = item as HistoryRecord;
    clientName = hist.clientName;
    cnpj = hist.cnpj;
    numeroNota = hist.invoiceNumber;
    dataEmissao = hist.invoiceDate;
    valorFormatted = hist.invoiceValueFormatted;
    method = hist.identificationMethod;
    diagnosticNotes = hist.diagnosticSummary;
    rawText = hist.rawTextSnippet || 'Texto bruto arquivado no histórico.';
  }

  const getMethodBadge = (m: string) => {
    switch (m) {
      case 'CLIENTE_CADASTRADO_POR_CNPJ':
        return {
          label: 'CLIENTE CADASTRADO POR CNPJ',
          desc: 'Identificado diretamente no cadastro de clientes.',
          color: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70',
        };
      case 'CNPJ_CONTEXTO':
        return {
          label: 'CNPJ + CONTEXTO (TOMADOR)',
          desc: 'Identificado por análise contextual das entidades na nota.',
          color: 'bg-zinc-100 dark:bg-zinc-800/80 text-zinc-800 dark:text-zinc-200 border-[#E6E6E1] dark:border-[#262930]',
        };
      case 'IDENTIFICACAO_AUTOMATICA':
        return {
          label: 'IDENTIFICAÇÃO AUTOMÁTICA',
          desc: 'Tomador identificado pelas regras de leitura automática.',
          color: 'bg-zinc-100 dark:bg-zinc-800/80 text-zinc-800 dark:text-zinc-200 border-[#E6E6E1] dark:border-[#262930]',
        };
      case 'CONFIRMACAO_MANUAL':
        return {
          label: 'CONFIRMADO MANUALMENTE',
          desc: 'Dados validados na etapa de revisão.',
          color: 'bg-zinc-100 dark:bg-zinc-800/80 text-zinc-800 dark:text-zinc-200 border-[#E6E6E1] dark:border-[#262930]',
        };
      default:
        return {
          label: 'PENDENTE / NÃO IDENTIFICADO',
          desc: 'Nenhum CNPJ correspondente foi detectado com precisão.',
          color: 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/70',
        };
    }
  };

  const badgeInfo = getMethodBadge(method);

  return (
    <div className="fixed inset-0 z-50 bg-zinc-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-[#16181D] rounded-xl shadow-2xl border border-[#E6E6E1] dark:border-[#262930] w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden text-zinc-900 dark:text-zinc-100">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E6E6E1] dark:border-[#262930] flex items-center justify-between bg-[#FAF9F7] dark:bg-[#111317]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold truncate">{originalFileName}</h2>
              <span className="text-[11px] text-zinc-500 block">
                Detalhes extraídos da nota fiscal
              </span>
            </div>
          </div>
          <button
            id="btn-close-invoice-modal"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-[#E6E6E1] dark:border-[#262930] px-5">
          <button
            id="tab-btn-details"
            onClick={() => setActiveTab('details')}
            className={`py-2.5 px-3 text-xs font-medium border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'details'
                ? 'border-zinc-900 dark:border-zinc-100 text-zinc-900 dark:text-zinc-100 font-semibold'
                : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Dados Estruturados</span>
          </button>
          <button
            id="tab-btn-raw"
            onClick={() => setActiveTab('rawText')}
            className={`py-2.5 px-3 text-xs font-medium border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'rawText'
                ? 'border-zinc-900 dark:border-zinc-100 text-zinc-900 dark:text-zinc-100 font-semibold'
                : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            <FileCode className="w-3.5 h-3.5" />
            <span>Texto Bruto do PDF</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {activeTab === 'details' ? (
            <>
              <div className={`p-3.5 rounded-xl border ${badgeInfo.color}`}>
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-wider block">
                      {badgeInfo.label}
                    </span>
                    <p className="text-xs mt-0.5 opacity-90">{diagnosticNotes || badgeInfo.desc}</p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div className="p-4 rounded-xl bg-[#FAF9F7] dark:bg-[#111317] border border-[#E6E6E1] dark:border-[#262930] space-y-2.5">
                  <h3 className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wider flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5" /> Cliente
                  </h3>
                  <div>
                    <span className="text-[11px] text-zinc-500 block">Tomador</span>
                    <span className="text-sm font-semibold">{clientName}</span>
                  </div>
                  <div>
                    <span className="text-[11px] text-zinc-500 block">CNPJ</span>
                    <span className="text-xs font-mono text-zinc-700 dark:text-zinc-300">{cnpj}</span>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#FAF9F7] dark:bg-[#111317] border border-[#E6E6E1] dark:border-[#262930] space-y-2.5">
                  <h3 className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wider flex items-center gap-1.5">
                    <Hash className="w-3.5 h-3.5" /> Dados Fiscais
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-[11px] text-zinc-500 block">Número NF</span>
                      <span className="text-sm font-semibold font-mono">{numeroNota}</span>
                    </div>
                    <div>
                      <span className="text-[11px] text-zinc-500 block">Emissão</span>
                      <span className="text-sm font-medium tabular-nums">{dataEmissao}</span>
                    </div>
                  </div>
                  <div>
                    <span className="text-[11px] text-zinc-500 block">Valor Total</span>
                    <span className="text-base font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {valorFormatted}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-2 p-4 rounded-xl bg-[#FAF9F7] dark:bg-[#111317] border border-[#E6E6E1] dark:border-[#262930] text-xs">
                <h3 className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wider">
                  Entidades &amp; Nomenclatura
                </h3>
                <p>
                  <span className="text-zinc-500">Prestador:</span> {prestadorStr}
                </p>
                <p>
                  <span className="text-zinc-500">Tomador:</span> {tomadorStr}
                </p>
                <p className="pt-1 border-t border-[#E6E6E1] dark:border-[#262930]">
                  <span className="text-zinc-500 block text-[11px]">Nome padronizado:</span>
                  <span className="font-mono font-medium break-all">{generatedFileName}</span>
                </p>
              </div>
            </>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-zinc-500">
                <span>Camada de texto extraída do PDF</span>
                <span className="font-mono text-[11px]">{rawText.length} caracteres</span>
              </div>
              <pre className="p-4 rounded-xl bg-zinc-950 text-zinc-200 text-xs font-mono leading-relaxed overflow-x-auto max-h-96 whitespace-pre-wrap select-text border border-zinc-800">
                {rawText || 'Nenhum texto pesquisável encontrado neste PDF.'}
              </pre>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#E6E6E1] dark:border-[#262930] bg-[#FAF9F7] dark:bg-[#111317] flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
            <HardDrive className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Armazenamento local seguro</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              id="btn-modal-view-original-pdf"
              onClick={() => setShowPdfViewer(true)}
              className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-950 transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Visualizar PDF</span>
            </button>
            <button
              id="btn-close-modal-bottom"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-zinc-200 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-300 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
            >
              Fechar
            </button>
          </div>
        </div>
      </div>

      {showPdfViewer && (
        <PdfViewerModal item={item} onClose={() => setShowPdfViewer(false)} />
      )}
    </div>
  );
};
