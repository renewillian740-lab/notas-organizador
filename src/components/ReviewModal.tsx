import React, { useState, useEffect } from 'react';
import {
  X,
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  FileQuestion,
  Eye,
  Info,
} from 'lucide-react';
import { InvoiceItem, CandidateClient } from '../types';
import { formatCNPJ, cleanCNPJ, isValidCNPJ } from '../utils/cnpjValidator';
import { parseMonetaryValue } from '../services/pdfExtractor';
import { PdfViewerModal } from './PdfViewerModal';

interface ReviewModalProps {
  pendingItems: InvoiceItem[];
  onClose: () => void;
  onSaveItemReview: (
    itemId: string,
    updatedData: {
      clientName: string;
      cnpj: string;
      registerNewClient: boolean;
      manualNumber?: string;
      manualDate?: string;
      manualValue?: number;
    }
  ) => void;
}

export const ReviewModal: React.FC<ReviewModalProps> = ({
  pendingItems,
  onClose,
  onSaveItemReview,
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const currentItem = pendingItems[currentIndex];

  const [selectedCnpj, setSelectedCnpj] = useState('');
  const [customName, setCustomName] = useState('');
  const [registerNewClient, setRegisterNewClient] = useState(true);
  const [manualNumber, setManualNumber] = useState('');
  const [manualDate, setManualDate] = useState('');
  const [manualValue, setManualValue] = useState('');
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  useEffect(() => {
    if (currentItem && currentItem.extractedData) {
      const selected = currentItem.extractedData.selectedClient;
      const topCand = currentItem.extractedData.candidateClients[0];

      setSelectedCnpj(selected?.cnpj || topCand?.cnpj || '');
      setCustomName(selected?.name || topCand?.name || '');
      setRegisterNewClient(true);
      setManualNumber(currentItem.extractedData.numeroNota || '');
      setManualDate(currentItem.extractedData.dataEmissao || '');
      setManualValue(
        currentItem.extractedData.valorTotal !== null &&
          currentItem.extractedData.valorTotal !== undefined &&
          currentItem.extractedData.valorTotal > 0
          ? currentItem.extractedData.valorTotal.toFixed(2).replace('.', ',')
          : ''
      );
    } else if (currentItem) {
      setSelectedCnpj('');
      setCustomName('');
      setRegisterNewClient(false);
      setManualNumber('');
      setManualDate('');
      setManualValue('');
    }
  }, [currentIndex, currentItem]);

  if (!currentItem) return null;

  const isNeedsOcr = currentItem.extractedData?.needsOcr;
  const isAmbiguous = currentItem.extractedData?.identificationMethod === 'NAO_IDENTIFICADO';
  const isUnregistered =
    currentItem.extractedData?.selectedClient &&
    !currentItem.extractedData.selectedClient.isPreRegistered;
  const isMissingValue =
    !currentItem.extractedData?.valorTotal || currentItem.extractedData.valorTotal <= 0;

  const candidates: CandidateClient[] = currentItem.extractedData?.candidateClients || [];

  const handleSelectCandidate = (candidate: CandidateClient) => {
    setSelectedCnpj(candidate.cnpj);
    setCustomName(candidate.name);
  };

  const handleApply = () => {
    const clean = cleanCNPJ(selectedCnpj);
    let valNum: number | undefined = undefined;
    if (manualValue.trim()) {
      const parsed = parseMonetaryValue(manualValue);
      if (parsed !== null) valNum = parsed;
    }

    onSaveItemReview(currentItem.id, {
      clientName: customName.trim() || 'CLIENTE_CONFIRMADO',
      cnpj: clean ? formatCNPJ(clean) : '',
      registerNewClient: registerNewClient && isValidCNPJ(clean),
      manualNumber: manualNumber.trim() || undefined,
      manualDate: manualDate.trim() || undefined,
      manualValue: valNum,
    });

    if (currentIndex < pendingItems.length - 1) {
      setCurrentIndex(currentIndex + 1);
    } else {
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-zinc-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto text-zinc-900 dark:text-zinc-100">
      <div
        id="modal-review-stepper"
        className="bg-white dark:bg-[#16181D] rounded-xl shadow-2xl border border-[#E6E6E1] dark:border-[#262930] w-full max-w-2xl overflow-hidden flex flex-col max-h-[92vh]"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E6E6E1] dark:border-[#262930] flex items-center justify-between bg-[#FAF9F7] dark:bg-[#111317]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold">Revisão de Nota Fiscal</h2>
                <span className="text-[11px] px-2 py-0.5 rounded-md font-medium bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 tabular-nums">
                  {currentIndex + 1} de {pendingItems.length}
                </span>
              </div>
              <p className="text-[11px] text-zinc-500 font-mono truncate">
                {currentItem.originalFileName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              id="btn-review-view-pdf"
              type="button"
              onClick={() => setIsPreviewOpen(true)}
              className="px-2.5 py-1.5 rounded-lg border border-[#E6E6E1] dark:border-[#262930] bg-white dark:bg-[#16181D] hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Ver PDF</span>
            </button>
            <button
              id="btn-close-review"
              onClick={onClose}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {isNeedsOcr ? (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/70 text-rose-900 dark:text-rose-200 text-xs flex items-start gap-2.5">
              <FileQuestion className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <strong className="font-semibold block">Documento sem texto pesquisável</strong>
                <p className="mt-0.5 opacity-90">
                  Este PDF foi digitalizado como imagem. Preencha os dados manualmente para organizar.
                </p>
              </div>
            </div>
          ) : isAmbiguous ? (
            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 text-amber-900 dark:text-amber-200 text-xs flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <strong className="font-semibold block">Cliente não identificado com certeza</strong>
                <p className="mt-0.5 opacity-90">
                  Selecione um candidato abaixo ou informe o nome e CNPJ corretos.
                </p>
              </div>
            </div>
          ) : isMissingValue ? (
            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 text-amber-900 dark:text-amber-200 text-xs flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <strong className="font-semibold block">Valor não lido automaticamente</strong>
                <p className="mt-0.5 opacity-90">
                  Consulte o botão &quot;Ver PDF&quot; acima e informe o valor total da nota.
                </p>
              </div>
            </div>
          ) : isUnregistered ? (
            <div className="p-3.5 rounded-xl bg-zinc-100 dark:bg-zinc-800/60 border border-[#E6E6E1] dark:border-[#262930] text-zinc-800 dark:text-zinc-200 text-xs flex items-start gap-2.5">
              <Info className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <strong className="font-semibold block">Nova empresa identificada</strong>
                <p className="mt-0.5 text-zinc-600 dark:text-zinc-400">
                  Confirme o nome padrão da pasta e salve no cadastro permanente de clientes.
                </p>
              </div>
            </div>
          ) : null}

          {candidates.length > 0 && (
            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wider block">
                Candidatos encontrados no PDF
              </label>
              <div className="grid grid-cols-1 gap-2">
                {candidates.map((cand, idx) => {
                  const isSelected = selectedCnpj === cand.cnpj;
                  return (
                    <button
                      type="button"
                      key={idx}
                      onClick={() => handleSelectCandidate(cand)}
                      className={`text-left p-3 rounded-lg border text-xs transition-colors flex items-center justify-between cursor-pointer ${
                        isSelected
                          ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-100/70 dark:bg-zinc-800/70'
                          : 'border-[#E6E6E1] dark:border-[#262930] bg-[#FAF9F7] dark:bg-[#111317] hover:bg-zinc-100 dark:hover:bg-zinc-800'
                      }`}
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold">{cand.name}</span>
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-zinc-200 dark:bg-zinc-700">
                            {cand.role}
                          </span>
                        </div>
                        <div className="text-zinc-500 font-mono text-[11px]">{cand.cnpj}</div>
                      </div>
                      {isSelected && <Check className="w-4 h-4 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-3.5 pt-2 border-t border-[#E6E6E1] dark:border-[#262930]">
            <div>
              <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1">
                Nome do cliente (para pastas e arquivos)
              </label>
              <input
                id="input-review-client-name"
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Ex: ACME LOGISTICA"
                className="w-full px-3 py-2 rounded-lg border border-[#E6E6E1] dark:border-[#262930] text-xs font-semibold bg-[#F7F7F5] dark:bg-[#111317] focus:outline-hidden"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1">
                CNPJ do Tomador
              </label>
              <input
                id="input-review-cnpj"
                type="text"
                value={selectedCnpj}
                onChange={(e) => setSelectedCnpj(e.target.value)}
                placeholder="00.000.000/0000-00"
                className="w-full px-3 py-2 rounded-lg border border-[#E6E6E1] dark:border-[#262930] text-xs font-mono bg-[#F7F7F5] dark:bg-[#111317] focus:outline-hidden"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block mb-1">
                  Número NF
                </label>
                <input
                  type="text"
                  value={manualNumber}
                  onChange={(e) => setManualNumber(e.target.value)}
                  placeholder="1234"
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E6E1] dark:border-[#262930] text-xs font-mono bg-[#F7F7F5] dark:bg-[#111317]"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 block mb-1">
                  Emissão
                </label>
                <input
                  type="text"
                  value={manualDate}
                  onChange={(e) => setManualDate(e.target.value)}
                  placeholder="18/09/2026"
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E6E1] dark:border-[#262930] text-xs font-mono bg-[#F7F7F5] dark:bg-[#111317]"
                />
              </div>
              <div>
                <label
                  className={`text-[11px] font-medium block mb-1 ${
                    isMissingValue ? 'text-amber-700 dark:text-amber-400' : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  Valor (R$) {isMissingValue ? '*' : ''}
                </label>
                <input
                  type="text"
                  value={manualValue}
                  onChange={(e) => setManualValue(e.target.value)}
                  placeholder="1.500,00"
                  className={`w-full px-3 py-2 rounded-lg border text-xs font-mono bg-[#F7F7F5] dark:bg-[#111317] ${
                    isMissingValue
                      ? 'border-amber-500'
                      : 'border-[#E6E6E1] dark:border-[#262930]'
                  }`}
                />
              </div>
            </div>

            <label
              htmlFor="check-register-client"
              className="p-3 rounded-lg bg-[#FAF9F7] dark:bg-[#111317] border border-[#E6E6E1] dark:border-[#262930] flex items-start gap-2.5 text-xs cursor-pointer"
            >
              <input
                type="checkbox"
                id="check-register-client"
                checked={registerNewClient}
                onChange={(e) => setRegisterNewClient(e.target.checked)}
                className="mt-0.5 rounded border-zinc-300 dark:border-zinc-700 cursor-pointer"
              />
              <span>
                <strong className="font-semibold block">Salvar no cadastro de clientes</strong>
                <span className="text-[11px] text-zinc-500">
                  Nas próximas notas deste CNPJ, este nome será aplicado automaticamente.
                </span>
              </span>
            </label>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#E6E6E1] dark:border-[#262930] bg-[#FAF9F7] dark:bg-[#111317] flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={() => setCurrentIndex((prev) => prev - 1)}
              className="p-1.5 rounded-lg border border-[#E6E6E1] dark:border-[#262930] text-zinc-600 dark:text-zinc-300 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={currentIndex === pendingItems.length - 1}
              onClick={() => setCurrentIndex((prev) => prev + 1)}
              className="p-1.5 rounded-lg border border-[#E6E6E1] dark:border-[#262930] text-zinc-600 dark:text-zinc-300 disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 cursor-pointer"
            >
              Fechar
            </button>
            <button
              id="btn-confirm-review-item"
              type="button"
              onClick={handleApply}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-950 cursor-pointer"
            >
              {currentIndex < pendingItems.length - 1 ? 'Confirmar e próxima' : 'Confirmar e concluir'}
            </button>
          </div>
        </div>
      </div>

      {isPreviewOpen && (
        <PdfViewerModal item={currentItem} onClose={() => setIsPreviewOpen(false)} />
      )}
    </div>
  );
};
