import React, { useState, useMemo, useEffect } from 'react';
import {
  FileText,
  Eye,
  FolderOpen,
  FolderUp,
  FolderKanban,
  ChevronRight,
  Calculator,
  CheckCircle2,
  CircleDollarSign,
} from 'lucide-react';
import { HistoryRecord } from '../types';
import { PdfViewerModal } from './PdfViewerModal';
import { RevenueChart } from './RevenueChart';
import { groupHistoryByMonth, parseYearMonthFromRecord, formatBRL } from '../utils/monthUtils';
import { db } from '../services/db';
import { localStore } from '../services/localStore';
import { AppTabId } from './Sidebar';

interface DashboardProps {
  totalNotesLifetime: number;
  processedNotesLifetime: number;
  pendingNotesCount: number;
  clientsCount: number;
  recentHistory: HistoryRecord[];
  onNavigateTab: (tab: AppTabId) => void;
  onViewInvoiceDetails: (record: HistoryRecord) => void;
  onLoadSamples: () => void;
  onDataChanged?: () => void;
}

export const Dashboard: React.FC<DashboardProps> = ({
  totalNotesLifetime,
  processedNotesLifetime,
  pendingNotesCount,
  clientsCount,
  recentHistory,
  onNavigateTab,
  onViewInvoiceDetails,
  onLoadSamples,
  onDataChanged,
}) => {
  const [selectedPdfToView, setSelectedPdfToView] = useState<HistoryRecord | null>(null);
  const [selectedYear, setSelectedYear] = useState<string>('ALL');
  const [lastFolderName, setLastFolderName] = useState<string | null>(null);

  const settings = db.getSettings();
  const taxRate = settings.defaultTaxRate ?? 6.0;
  const rbt12Limit = settings.annualRevenueGoal && settings.annualRevenueGoal > 0 ? settings.annualRevenueGoal : 180000;
  const dasPayments = db.getDasPayments();

  useEffect(() => {
    localStore.getDirHandle('last_source_dir').then((h) => {
      if (h?.name) setLastFolderName(h.name);
    });
  }, []);

  const availableYears = useMemo(() => {
    const years = new Set<string>();
    for (const r of recentHistory) {
      years.add(String(parseYearMonthFromRecord(r).year));
    }
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [recentHistory]);

  const scopedHistory = useMemo(() => {
    if (selectedYear === 'ALL') return recentHistory;
    return recentHistory.filter((r) => String(parseYearMonthFromRecord(r).year) === selectedYear);
  }, [recentHistory, selectedYear]);

  const monthlyGroups = useMemo(() => groupHistoryByMonth(scopedHistory), [scopedHistory]);
  const allMonthlyGroups = useMemo(() => groupHistoryByMonth(recentHistory), [recentHistory]);

  const totalRevenueScoped = useMemo(
    () => scopedHistory.reduce((sum, h) => sum + (h.invoiceValue || 0), 0),
    [scopedHistory]
  );

  const receivedTotal = useMemo(
    () => scopedHistory.filter((h) => h.isPaid).reduce((sum, h) => sum + (h.invoiceValue || 0), 0),
    [scopedHistory]
  );
  const openTotal = Math.max(0, totalRevenueScoped - receivedTotal);

  const latestGroup = allMonthlyGroups[0] || null;
  const nextDasEstimate = latestGroup ? latestGroup.totalValue * (taxRate / 100) : 0;
  const latestDasPaid = latestGroup ? Boolean(dasPayments[latestGroup.monthKey]?.paid) : false;

  const rbt12 = useMemo(
    () => allMonthlyGroups.slice(0, 12).reduce((sum, g) => sum + g.totalValue, 0),
    [allMonthlyGroups]
  );
  const rbt12Percent = Math.min(100, Math.round((rbt12 / rbt12Limit) * 100));

  const topClients = useMemo(() => {
    const map = new Map<string, { name: string; total: number; count: number }>();
    for (const r of scopedHistory) {
      const name = r.clientName || 'Cliente não identificado';
      const cur = map.get(name) || { name, total: 0, count: 0 };
      cur.total += r.invoiceValue || 0;
      cur.count += 1;
      map.set(name, cur);
    }
    return Array.from(map.values())
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);
  }, [scopedHistory]);

  const handleTogglePaid = (id: string) => {
    db.toggleInvoicePaid(id);
    onDataChanged?.();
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
            Visão Geral
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Faturamento consolidado, previsão do DAS e organização de notas fiscais.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {availableYears.length > 1 && (
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] text-zinc-800 dark:text-zinc-200"
            >
              <option value="ALL">Todos os anos</option>
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  Ano {y}
                </option>
              ))}
            </select>
          )}

          <button
            id="btn-dash-load-samples"
            onClick={onLoadSamples}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5 text-zinc-500" />
            <span>Exemplos</span>
          </button>

          <button
            id="btn-dash-upload-data"
            onClick={() => onNavigateTab('upload')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <FolderUp className="w-3.5 h-3.5 text-zinc-500" />
            <span>Importar lote</span>
          </button>

          <button
            id="btn-dash-start-process"
            onClick={() => onNavigateTab('process')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-950 transition-colors cursor-pointer"
          >
            <FolderKanban className="w-3.5 h-3.5" />
            <span>Organizar pastas</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] space-y-1.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block">
            {selectedYear === 'ALL' ? 'Faturamento acumulado' : `Faturamento ${selectedYear}`}
          </span>
          <div className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 tabular-nums">
            {formatBRL(totalRevenueScoped)}
          </div>
          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
            {scopedHistory.length} {scopedHistory.length === 1 ? 'nota emitida' : 'notas emitidas'}
          </div>
        </div>

        <button
          type="button"
          id="btn-dash-open-taxes-tab"
          onClick={() => onNavigateTab('taxes')}
          className="p-4 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors text-left space-y-1.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              {latestGroup ? `DAS ${latestGroup.shortLabel}` : 'Previsão de DAS'}
            </span>
            {latestGroup && (
              <span
                className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${
                  latestDasPaid
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                }`}
              >
                {latestDasPaid ? 'Pago' : `${taxRate}%`}
              </span>
            )}
          </div>
          <div className="text-2xl font-semibold tracking-tight text-amber-700 dark:text-amber-400 tabular-nums">
            {formatBRL(nextDasEstimate)}
          </div>
          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 flex items-center justify-between">
            <span>Vencimento dia 20</span>
            <span className="inline-flex items-center gap-0.5 text-zinc-700 dark:text-zinc-300 font-medium">
              Simular <ChevronRight className="w-3 h-3" />
            </span>
          </div>
        </button>

        <div className="p-4 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] space-y-1.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block">
            Recebido no Caixa
          </span>
          <div className="text-2xl font-semibold tracking-tight text-emerald-700 dark:text-emerald-400 tabular-nums">
            {formatBRL(receivedTotal)}
          </div>
          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
            Em aberto: <strong className="text-zinc-700 dark:text-zinc-300 font-medium">{formatBRL(openTotal)}</strong>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] space-y-1.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block">
            Clientes &amp; Notas
          </span>
          <div className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 tabular-nums">
            {clientsCount} <span className="text-sm font-normal text-zinc-500">clientes</span>
          </div>
          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
            {processedNotesLifetime}/{totalNotesLifetime} notas •{' '}
            {pendingNotesCount > 0 ? (
              <span className="text-amber-700 dark:text-amber-400 font-medium">
                {pendingNotesCount} revisão
              </span>
            ) : (
              'Sem pendências'
            )}
          </div>
        </div>
      </div>

      {/* 12-Col Cockpit */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left 8 cols: Chart + Recent Invoices */}
        <div className="lg:col-span-8 space-y-5">
          {/* Monthly Evolution Chart */}
          <div className="p-5 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] space-y-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Evolução Mensal
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Faturamento líquido e provisão de imposto mês a mês
                </p>
              </div>
              <button
                id="btn-dash-open-monthly-tab"
                onClick={() => onNavigateTab('monthly')}
                className="text-xs font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Visão mensal</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <RevenueChart
              groups={monthlyGroups}
              taxRate={taxRate}
              onSelectMonth={() => onNavigateTab('monthly')}
            />
          </div>

          {/* Recent Notes Table */}
          <div className="bg-white dark:bg-[#16181D] rounded-xl border border-[#E6E6E1] dark:border-[#262930] overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="px-4 py-3 border-b border-[#E6E6E1] dark:border-[#262930] flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Últimas Notas Processadas
                </h2>
              </div>
              {recentHistory.length > 0 && (
                <button
                  onClick={() => onNavigateTab('history')}
                  className="text-xs font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100 inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Ver histórico ({recentHistory.length})</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF9F7] dark:bg-[#1B1E24] border-b border-[#E6E6E1] dark:border-[#262930] text-zinc-500 dark:text-zinc-400 font-medium uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="py-2.5 px-3">Nota / Cliente</th>
                    <th className="py-2.5 px-2.5">Emissão</th>
                    <th className="py-2.5 px-2.5 text-right">Valor</th>
                    <th className="py-2.5 px-2.5">Status</th>
                    <th className="py-2.5 px-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEFEA] dark:divide-[#23262E]">
                  {scopedHistory.length > 0 ? (
                    scopedHistory.slice(0, 6).map((item) => (
                      <tr
                        key={item.id}
                        className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/35 transition-colors"
                      >
                        <td className="py-2.5 px-3 max-w-[175px]">
                          <span className="font-medium text-zinc-900 dark:text-zinc-100 block truncate">
                            {item.clientName}
                          </span>
                          <span
                            className="text-[11px] text-zinc-500 font-mono block truncate"
                            title={item.generatedFileName}
                          >
                            NF {item.invoiceNumber || 'S/N'} • {item.generatedFileName}
                          </span>
                        </td>
                        <td className="py-2.5 px-2.5 text-zinc-600 dark:text-zinc-400 tabular-nums font-mono text-[11px] whitespace-nowrap">
                          {item.invoiceDate}
                        </td>
                        <td className="py-2.5 px-2.5 text-right font-medium text-zinc-900 dark:text-zinc-100 tabular-nums whitespace-nowrap">
                          {item.invoiceValueFormatted}
                        </td>
                        <td className="py-2.5 px-2.5 whitespace-nowrap">
                          <div className="flex items-center gap-1">
                            {getStatusBadge(item.status)}
                            <button
                              type="button"
                              onClick={() => handleTogglePaid(item.id)}
                              title={item.isPaid ? 'Recebida (clique para marcar em aberto)' : 'Marcar como recebida'}
                              className={`p-1 rounded transition-colors cursor-pointer ${
                                item.isPaid
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200'
                              }`}
                            >
                              {item.isPaid ? (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              ) : (
                                <CircleDollarSign className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              id={`btn-dash-view-pdf-${item.id}`}
                              onClick={() => setSelectedPdfToView(item)}
                              className="px-2 py-1 rounded-md text-[11px] font-medium text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors inline-flex items-center gap-1 cursor-pointer"
                            >
                              <FileText className="w-3 h-3" /> PDF
                            </button>
                            <button
                              id={`btn-dash-view-detail-${item.id}`}
                              onClick={() => onViewInvoiceDetails(item)}
                              className="px-2 py-1 rounded-md text-[11px] font-medium text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Eye className="w-3 h-3" /> Ver
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-zinc-500">
                        <FileText className="w-6 h-6 mx-auto mb-2 opacity-30" />
                        <p className="font-medium text-xs text-zinc-700 dark:text-zinc-300">
                          Nenhuma nota fiscal processada ainda
                        </p>
                        <p className="text-[11px] mt-0.5">
                          Selecione uma pasta em &quot;Organizar pastas&quot; ou clique em &quot;Exemplos&quot;.
                        </p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right 4 cols: Mac Folder Shortcut + RBT12 + Top Clients */}
        <div className="lg:col-span-4 space-y-5">
          {/* Quick Mac Organizer Card */}
          <div className="p-5 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] space-y-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Pastas do Mac
              </span>
              <FolderKanban className="w-4 h-4 text-zinc-400" />
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
              {lastFolderName
                ? `Última pasta usada: "${lastFolderName}". Reabra com um clique para organizar novas notas.`
                : 'Escolha a pasta onde você baixa as notas fiscais para separar automaticamente por mês e cliente.'}
            </p>
            <button
              type="button"
              onClick={() => onNavigateTab('process')}
              className="w-full py-2 px-3 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-950 text-xs font-semibold transition-colors cursor-pointer"
            >
              {lastFolderName ? 'Ir para Organizar Pastas' : 'Selecionar Pasta Agora'}
            </button>
          </div>

          {/* RBT12 Status */}
          <div className="p-5 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] space-y-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Limite RBT12 (Faixa 1)
              </span>
              <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                {rbt12Percent}%
              </span>
            </div>
            <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
              {formatBRL(rbt12)}{' '}
              <span className="text-xs font-normal text-zinc-500">
                / {formatBRL(rbt12Limit)}
              </span>
            </div>
            <div className="w-full h-1.5 bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all ${
                  rbt12Percent >= 90 ? 'bg-amber-500' : 'bg-zinc-900 dark:bg-zinc-200'
                }`}
                style={{ width: `${Math.max(2, rbt12Percent)}%` }}
              />
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('taxes')}
              className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 inline-flex items-center gap-1 cursor-pointer"
            >
              <Calculator className="w-3 h-3" />
              <span>Ver detalhes em Impostos</span>
            </button>
          </div>

          {/* Top Clients */}
          <div className="p-5 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] space-y-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Principais Clientes
              </span>
              <button
                type="button"
                onClick={() => onNavigateTab('clients')}
                className="text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
              >
                Ver todos
              </button>
            </div>

            {topClients.length > 0 ? (
              <div className="space-y-2.5">
                {topClients.map((client) => {
                  const pct =
                    totalRevenueScoped > 0
                      ? Math.round((client.total / totalRevenueScoped) * 100)
                      : 0;
                  return (
                    <div key={client.name} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-zinc-800 dark:text-zinc-200 truncate">
                          {client.name}
                        </span>
                        <span className="text-zinc-900 dark:text-zinc-100 font-medium tabular-nums shrink-0">
                          {formatBRL(client.total)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-1 bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-zinc-800 dark:bg-zinc-300"
                            style={{ width: `${Math.max(4, pct)}%` }}
                          />
                        </div>
                        <span className="text-[10px] text-zinc-500 tabular-nums w-8 text-right">
                          {pct}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-zinc-500">
                Os clientes com maior volume aparecerão aqui após o processamento.
              </p>
            )}
          </div>
        </div>
      </div>

      {selectedPdfToView && (
        <PdfViewerModal item={selectedPdfToView} onClose={() => setSelectedPdfToView(null)} />
      )}
    </div>
  );
};
