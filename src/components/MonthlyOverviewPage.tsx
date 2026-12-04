import React, { useState, useMemo } from 'react';
import {
  FileText,
  Download,
  Eye,
  Calculator,
  Search,
  Package,
} from 'lucide-react';
import { HistoryRecord } from '../types';
import {
  groupHistoryByMonth,
  MonthlyGroup,
  exportMonthlyGroupCSV,
  formatBRL,
} from '../utils/monthUtils';
import { createAccountantPackageZip, triggerBlobDownload } from '../services/fileOrganizer';
import { PdfViewerModal } from './PdfViewerModal';
import { RevenueChart } from './RevenueChart';
import { db } from '../services/db';
import { AppTabId } from './Sidebar';

interface MonthlyOverviewPageProps {
  history: HistoryRecord[];
  onViewInvoiceDetails: (record: HistoryRecord) => void;
  onNavigateTab: (tab: AppTabId) => void;
}

export const MonthlyOverviewPage: React.FC<MonthlyOverviewPageProps> = ({
  history,
  onViewInvoiceDetails,
  onNavigateTab,
}) => {
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>('LATEST');
  const [searchInMonth, setSearchInMonth] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedPdfToView, setSelectedPdfToView] = useState<HistoryRecord | null>(null);
  const [exportingZip, setExportingZip] = useState(false);

  const defaultRate = db.getSettings().defaultTaxRate ?? 6.0;
  const monthlyGroups = useMemo(() => groupHistoryByMonth(history), [history]);

  const activeGroup = useMemo<MonthlyGroup | null>(() => {
    if (monthlyGroups.length === 0) return null;
    if (selectedMonthKey === 'LATEST') return monthlyGroups[0];
    return monthlyGroups.find((g) => g.monthKey === selectedMonthKey) || monthlyGroups[0];
  }, [monthlyGroups, selectedMonthKey]);

  const filteredMonthRecords = useMemo(() => {
    if (!activeGroup) return [];
    return activeGroup.records.filter((rec) => {
      const q = searchInMonth.toLowerCase();
      const matchesSearch =
        q === '' ||
        rec.clientName.toLowerCase().includes(q) ||
        rec.originalFileName.toLowerCase().includes(q) ||
        rec.generatedFileName.toLowerCase().includes(q) ||
        (rec.invoiceNumber && rec.invoiceNumber.includes(searchInMonth)) ||
        (rec.cnpj && rec.cnpj.includes(searchInMonth));

      const matchesStatus = statusFilter === 'ALL' || rec.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [activeGroup, searchInMonth, statusFilter]);

  const receivedMonthTotal = useMemo(() => {
    if (!activeGroup) return 0;
    return activeGroup.records
      .filter((r) => r.isPaid)
      .reduce((sum, r) => sum + (r.invoiceValue || 0), 0);
  }, [activeGroup]);

  const handleExportPackage = async () => {
    if (!activeGroup) return;
    setExportingZip(true);
    try {
      const { blob } = await createAccountantPackageZip(activeGroup, defaultRate);
      triggerBlobDownload(blob, `Fechamento_${activeGroup.monthKey}_Contador.zip`);
    } catch (err: any) {
      alert('Erro ao gerar pacote do contador: ' + err.message);
    } finally {
      setExportingZip(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'PROCESSADO':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            Processada
          </span>
        );
      case 'REVISAR':
      case 'PENDENTE':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
            Revisão
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium bg-rose-50 text-rose-700 border border-rose-200/80 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
            Erro
          </span>
        );
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-5 text-zinc-900 dark:text-zinc-100">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Visão Mensal
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Fechamento por competência, comparativo mensal e exportação para o contador.
          </p>
        </div>

        {activeGroup && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              id="btn-calc-taxes-from-monthly"
              onClick={() => onNavigateTab('taxes')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <Calculator className="w-3.5 h-3.5 text-zinc-500" />
              <span>Impostos ({defaultRate}%)</span>
            </button>

            <button
              id="btn-export-active-month-csv"
              onClick={() => exportMonthlyGroupCSV(activeGroup)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-zinc-500" />
              <span>CSV ({activeGroup.shortLabel})</span>
            </button>

            <button
              type="button"
              onClick={handleExportPackage}
              disabled={exportingZip}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-950 transition-colors disabled:opacity-40 cursor-pointer"
            >
              <Package className="w-3.5 h-3.5" />
              <span>{exportingZip ? 'Gerando...' : 'Pacote do Contador (.zip)'}</span>
            </button>
          </div>
        )}
      </div>

      {monthlyGroups.length === 0 ? (
        <div className="p-12 text-center bg-white dark:bg-[#16181D] rounded-xl border border-[#E6E6E1] dark:border-[#262930] space-y-3">
          <FileText className="w-7 h-7 mx-auto text-zinc-400 opacity-40" />
          <div className="space-y-1 max-w-sm mx-auto">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Nenhuma nota fiscal processada
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Processe notas na aba &quot;Organizar Pastas&quot; ou carregue exemplos para acompanhar os meses.
            </p>
          </div>
          <button
            onClick={() => onNavigateTab('process')}
            className="px-4 py-2 rounded-lg bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
          >
            Organizar pastas agora
          </button>
        </div>
      ) : (
        <>
          {/* Month Pills */}
          <div className="p-2.5 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] flex items-center justify-between gap-3 overflow-x-auto">
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-xs font-medium text-zinc-500 px-1.5">Competência:</span>
              {monthlyGroups.map((group) => {
                const isSelected = activeGroup?.monthKey === group.monthKey;
                return (
                  <button
                    key={group.monthKey}
                    id={`btn-month-tab-${group.monthKey}`}
                    onClick={() => setSelectedMonthKey(group.monthKey)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer shrink-0 tabular-nums ${
                      isSelected
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 font-semibold'
                        : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {group.label} ({group.totalInvoices})
                  </button>
                );
              })}
            </div>
          </div>

          {activeGroup && (
            <>
              {/* 4 KPI Strip for Active Month */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="p-4 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] space-y-1">
                  <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                    Faturamento ({activeGroup.shortLabel})
                  </span>
                  <div className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 tabular-nums">
                    {activeGroup.totalValueFormatted}
                  </div>
                  <span className="text-[11px] text-zinc-500 block tabular-nums">
                    {activeGroup.totalInvoices} {activeGroup.totalInvoices === 1 ? 'nota' : 'notas'} • Ticket {activeGroup.averageValueFormatted}
                  </span>
                </div>

                <div className="p-4 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] space-y-1">
                  <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                    Imposto Estimado ({defaultRate}%)
                  </span>
                  <div className="text-2xl font-semibold tracking-tight text-amber-700 dark:text-amber-400 tabular-nums">
                    {formatBRL(activeGroup.totalValue * (defaultRate / 100))}
                  </div>
                  <span className="text-[11px] text-zinc-500 block tabular-nums">
                    Líquido: {formatBRL(activeGroup.totalValue * (1 - defaultRate / 100))}
                  </span>
                </div>

                <div className="p-4 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] space-y-1">
                  <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                    Recebido no Mês
                  </span>
                  <div className="text-2xl font-semibold tracking-tight text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {formatBRL(receivedMonthTotal)}
                  </div>
                  <span className="text-[11px] text-zinc-500 block tabular-nums">
                    A receber: {formatBRL(Math.max(0, activeGroup.totalValue - receivedMonthTotal))}
                  </span>
                </div>

                <div className="p-4 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] space-y-1">
                  <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                    Clientes no Período
                  </span>
                  <div className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 tabular-nums">
                    {activeGroup.topClients.length}
                  </div>
                  <span className="text-[11px] text-zinc-500 block truncate">
                    {activeGroup.topClients[0]
                      ? `Maior: ${activeGroup.topClients[0].clientName}`
                      : 'Sem clientes'}
                  </span>
                </div>
              </div>

              {/* Comparativo Gráfico */}
              {monthlyGroups.length > 1 && (
                <div className="p-5 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      Comparativo Mensal
                    </h3>
                    <span className="text-xs text-zinc-500">Clique em uma barra para alternar o mês</span>
                  </div>
                  <RevenueChart
                    groups={monthlyGroups}
                    taxRate={defaultRate}
                    selectedMonthKey={activeGroup.monthKey}
                    onSelectMonth={(key) => setSelectedMonthKey(key)}
                  />
                </div>
              )}

              {/* Tabela de Notas do Mês */}
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      Notas de {activeGroup.label}
                    </h2>
                    <p className="text-xs text-zinc-500">
                      {filteredMonthRecords.length} de {activeGroup.totalInvoices} notas
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                      <input
                        type="text"
                        placeholder="Buscar nota ou cliente..."
                        value={searchInMonth}
                        onChange={(e) => setSearchInMonth(e.target.value)}
                        className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-[#E6E6E1] dark:border-[#262930] bg-white dark:bg-[#16181D] text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-hidden"
                      />
                    </div>

                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-[#E6E6E1] dark:border-[#262930] bg-white dark:bg-[#16181D] text-zinc-800 dark:text-zinc-200 focus:outline-hidden"
                    >
                      <option value="ALL">Todos</option>
                      <option value="PROCESSADO">Processadas</option>
                      <option value="REVISAR">Revisão</option>
                      <option value="ERRO">Erros</option>
                    </select>
                  </div>
                </div>

                <div className="bg-white dark:bg-[#16181D] rounded-xl border border-[#E6E6E1] dark:border-[#262930] overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#FAF9F7] dark:bg-[#1B1E24] border-b border-[#E6E6E1] dark:border-[#262930] text-zinc-500 dark:text-zinc-400 font-medium uppercase tracking-wider text-[11px]">
                        <tr>
                          <th className="py-2.5 px-3">Arquivo</th>
                          <th className="py-2.5 px-3">Cliente</th>
                          <th className="py-2.5 px-2.5">NF</th>
                          <th className="py-2.5 px-2.5">Emissão</th>
                          <th className="py-2.5 px-2.5 text-right">Valor</th>
                          <th className="py-2.5 px-2.5">Status</th>
                          <th className="py-2.5 px-3 text-right">Ações</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EFEFEA] dark:divide-[#23262E]">
                        {filteredMonthRecords.length > 0 ? (
                          filteredMonthRecords.map((item) => (
                            <tr key={item.id} className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/35">
                              <td className="py-2.5 px-3 max-w-[180px]">
                                <span
                                  className="font-medium text-zinc-900 dark:text-zinc-100 block truncate"
                                  title={item.generatedFileName}
                                >
                                  {item.generatedFileName}
                                </span>
                                <span className="text-[11px] text-zinc-500 font-mono block truncate">
                                  {item.originalFileName}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 max-w-[170px]">
                                <span className="font-medium text-zinc-800 dark:text-zinc-200 block truncate">
                                  {item.clientName}
                                </span>
                                <span className="text-[11px] text-zinc-500 font-mono block truncate">
                                  {item.cnpj || '-'}
                                </span>
                              </td>
                              <td className="py-2.5 px-2.5 font-mono text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                                {item.invoiceNumber || 'S/N'}
                              </td>
                              <td className="py-2.5 px-2.5 text-zinc-600 dark:text-zinc-400 font-mono text-[11px] tabular-nums whitespace-nowrap">
                                {item.invoiceDate}
                              </td>
                              <td className="py-2.5 px-2.5 text-right font-medium text-zinc-900 dark:text-zinc-100 tabular-nums whitespace-nowrap">
                                {item.invoiceValueFormatted}
                              </td>
                              <td className="py-2.5 px-2.5 whitespace-nowrap">{getStatusBadge(item.status)}</td>
                              <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                <div className="flex items-center justify-end gap-1">
                                  <button
                                    id={`btn-month-view-pdf-${item.id}`}
                                    onClick={() => setSelectedPdfToView(item)}
                                    className="px-2 py-1 rounded-md text-[11px] font-medium text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <FileText className="w-3 h-3" /> PDF
                                  </button>
                                  <button
                                    id={`btn-month-view-detail-${item.id}`}
                                    onClick={() => onViewInvoiceDetails(item)}
                                    className="px-2 py-1 rounded-md text-[11px] font-medium text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Eye className="w-3 h-3" /> Detalhes
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={7} className="py-10 text-center text-zinc-500 text-xs">
                              Nenhuma nota encontrada com os filtros selecionados.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </>
          )}
        </>
      )}

      {selectedPdfToView && (
        <PdfViewerModal item={selectedPdfToView} onClose={() => setSelectedPdfToView(null)} />
      )}
    </div>
  );
};
