import React, { useState } from 'react';
import {
  X,
  Trash2,
  AlertTriangle,
  FileSpreadsheet,
  Users,
  HardDrive,
  Settings,
  RefreshCw,
  CheckCircle2,
} from 'lucide-react';
import { db } from '../services/db';

interface ResetModalProps {
  isOpen: boolean;
  onClose: () => void;
  onResetComplete: () => void;
}

export const ResetModal: React.FC<ResetModalProps> = ({
  isOpen,
  onClose,
  onResetComplete,
}) => {
  const [clearHistory, setClearHistory] = useState(true);
  const [clearStorage, setClearStorage] = useState(true);
  const [clearClients, setClearClients] = useState(true);
  const [resetSettings, setResetSettings] = useState(false);
  const [loading, setLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  if (!isOpen) return null;

  const handleConfirmReset = async () => {
    setLoading(true);
    setSuccessMsg('');

    try {
      const result = await db.resetAllSystemData({
        clearHistory,
        clearStorage,
        clearClients,
        resetSettings,
      });

      setSuccessMsg(result.message || 'Dados zerados com sucesso.');
      setTimeout(() => {
        setLoading(false);
        onResetComplete();
        onClose();
      }, 700);
    } catch (err: any) {
      console.error('Erro ao zerar dados:', err);
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/65 backdrop-blur-xs">
      <div
        id="modal-reset-all"
        className="w-full max-w-lg bg-white dark:bg-[#16181D] rounded-xl shadow-2xl border border-[#E6E6E1] dark:border-[#262930] overflow-hidden text-zinc-900 dark:text-zinc-100 flex flex-col max-h-[90vh]"
      >
        <div className="px-5 py-4 border-b border-[#E6E6E1] dark:border-[#262930] bg-[#FAF9F7] dark:bg-[#111317] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-rose-600 text-white flex items-center justify-center">
              <Trash2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold">Zerar Dados do Sistema</h2>
              <p className="text-[11px] text-zinc-500">Limpeza seletiva dos dados locais</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 rounded-xl flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Esta ação apaga os registros selecionados deste navegador (os PDFs nas pastas do seu Mac permanecem intactos). Exporte um backup em Configurações se desejar guardar.
            </p>
          </div>

          <div className="space-y-2.5 text-xs">
            <label className="flex items-start gap-3 p-3 rounded-lg border border-[#E6E6E1] dark:border-[#262930] hover:bg-zinc-50 dark:hover:bg-zinc-800/40 cursor-pointer">
              <input
                type="checkbox"
                checked={clearHistory}
                onChange={(e) => setClearHistory(e.target.checked)}
                className="mt-0.5 rounded border-zinc-300 cursor-pointer"
              />
              <div>
                <span className="font-semibold flex items-center gap-1.5">
                  <FileSpreadsheet className="w-3.5 h-3.5 text-rose-600" />
                  Histórico de Notas e Pagamentos DAS
                </span>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  Limpa notas registradas, relatórios mensais e marcações de DAS.
                </p>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3 rounded-lg border border-[#E6E6E1] dark:border-[#262930] hover:bg-zinc-50 dark:hover:bg-zinc-800/40 cursor-pointer">
              <input
                type="checkbox"
                checked={clearStorage}
                onChange={(e) => setClearStorage(e.target.checked)}
                className="mt-0.5 rounded border-zinc-300 cursor-pointer"
              />
              <div>
                <span className="font-semibold flex items-center gap-1.5">
                  <HardDrive className="w-3.5 h-3.5 text-rose-600" />
                  PDFs em cache local no navegador (IndexedDB)
                </span>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  Libera o espaço ocupado pelas cópias de visualização no navegador.
                </p>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3 rounded-lg border border-[#E6E6E1] dark:border-[#262930] hover:bg-zinc-50 dark:hover:bg-zinc-800/40 cursor-pointer">
              <input
                type="checkbox"
                checked={clearClients}
                onChange={(e) => setClearClients(e.target.checked)}
                className="mt-0.5 rounded border-zinc-300 cursor-pointer"
              />
              <div>
                <span className="font-semibold flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-rose-600" />
                  Cadastro de Clientes
                </span>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  Remove empresas cadastradas e nomes personalizados de pastas.
                </p>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3 rounded-lg border border-[#E6E6E1] dark:border-[#262930] hover:bg-zinc-50 dark:hover:bg-zinc-800/40 cursor-pointer">
              <input
                type="checkbox"
                checked={resetSettings}
                onChange={(e) => setResetSettings(e.target.checked)}
                className="mt-0.5 rounded border-zinc-300 cursor-pointer"
              />
              <div>
                <span className="font-semibold flex items-center gap-1.5">
                  <Settings className="w-3.5 h-3.5 text-zinc-500" />
                  Restaurar Configurações Padrão
                </span>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  Restaura estrutura de pastas, alíquota padrão (6%) e atalho de pasta.
                </p>
              </div>
            </label>
          </div>

          {successMsg && (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg flex items-center gap-2 text-xs font-medium text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              {successMsg}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-[#E6E6E1] dark:border-[#262930] bg-[#FAF9F7] dark:bg-[#111317] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="px-3.5 py-1.5 rounded-lg border border-[#E6E6E1] dark:border-[#262930] bg-white dark:bg-[#16181D] text-zinc-700 dark:text-zinc-200 text-xs font-medium cursor-pointer"
          >
            Cancelar
          </button>
          <button
            id="btn-confirm-reset-all"
            type="button"
            onClick={handleConfirmReset}
            disabled={loading || (!clearHistory && !clearStorage && !clearClients && !resetSettings)}
            className="px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            {loading ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Zerando...</span>
              </>
            ) : (
              <>
                <Trash2 className="w-3.5 h-3.5" />
                <span>Zerar selecionados</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
