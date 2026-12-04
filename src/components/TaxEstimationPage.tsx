import React, { useState, useMemo, useEffect } from 'react';
import {
  Copy,
  Check,
  Download,
  BookmarkCheck,
  Calculator,
  Package,
  CheckCircle2,
  Clock,
  AlertCircle,
} from 'lucide-react';
import { HistoryRecord, DasPaymentRecord } from '../types';
import { groupHistoryByMonth, formatBRL } from '../utils/monthUtils';
import { db } from '../services/db';
import { createAccountantPackageZip, triggerBlobDownload } from '../services/fileOrganizer';

interface TaxEstimationPageProps {
  history: HistoryRecord[];
  onViewInvoiceDetails: (item: HistoryRecord) => void;
  onNavigateTab: (
    tab: 'dashboard' | 'monthly' | 'process' | 'upload' | 'clients' | 'history' | 'settings' | 'taxes'
  ) => void;
}

function getDueDateInfo(monthKey: string): { label: string; daysDiff: number | null; statusText: string } {
  if (monthKey === 'ALL') {
    return { label: 'Dia 20 do mês subsequente', daysDiff: null, statusText: 'Consolidado' };
  }
  const parts = monthKey.split('-');
  if (parts.length !== 2) {
    return { label: 'Dia 20 do mês seguinte', daysDiff: null, statusText: '' };
  }

  let year = parseInt(parts[0], 10);
  let month = parseInt(parts[1], 10) + 1;
  if (month > 12) {
    month = 1;
    year += 1;
  }

  const dueDate = new Date(year, month - 1, 20);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.round((dueDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  const label = `20/${String(month).padStart(2, '0')}/${year}`;

  let statusText = '';
  if (diffDays > 1) statusText = `Vence em ${diffDays} dias`;
  else if (diffDays === 1) statusText = 'Vence amanhã';
  else if (diffDays === 0) statusText = 'Vence hoje';
  else statusText = `Vencido há ${Math.abs(diffDays)} dia(s)`;

  return { label, daysDiff: diffDays, statusText };
}

export const TaxEstimationPage: React.FC<TaxEstimationPageProps> = ({
  history,
  onViewInvoiceDetails,
}) => {
  const settings = db.getSettings();
  const rbt12Limit = settings.annualRevenueGoal && settings.annualRevenueGoal > 0
    ? settings.annualRevenueGoal
    : 180000;

  const [taxRate, setTaxRate] = useState<number>(() => {
    return settings.defaultTaxRate !== undefined && !isNaN(settings.defaultTaxRate)
      ? settings.defaultTaxRate
      : 6.0;
  });
  const [inputRateStr, setInputRateStr] = useState<string>(() => String(taxRate));

  const monthlyGroups = useMemo(() => groupHistoryByMonth(history), [history]);
  const [selectedPeriod, setSelectedPeriod] = useState<string>(() => {
    return monthlyGroups.length > 0 ? monthlyGroups[0].monthKey : 'ALL';
  });
  const [viewTab, setViewTab] = useState<'invoices' | 'monthly'>('invoices');
  const [dasPayments, setDasPayments] = useState<Record<string, DasPaymentRecord>>(() =>
    db.getDasPayments()
  );

  const [copiedToast, setCopiedToast] = useState(false);
  const [savedDefaultToast, setSavedDefaultToast] = useState(false);
  const [exportingZip, setExportingZip] = useState(false);

  useEffect(() => {
    setInputRateStr(String(taxRate));
  }, [taxRate]);

  useEffect(() => {
    if (selectedPeriod === 'ALL' && monthlyGroups.length > 0) {
      setSelectedPeriod(monthlyGroups[0].monthKey);
    }
  }, [monthlyGroups]);

  const handleRateChange = (val: string) => {
    setInputRateStr(val);
    const parsed = parseFloat(val.replace(',', '.'));
    if (!isNaN(parsed) && parsed >= 0 && parsed <= 100) {
      setTaxRate(parsed);
    }
  };

  const handleSaveAsDefault = () => {
    const current = db.getSettings();
    db.saveSettings({ ...current, defaultTaxRate: taxRate });
    setSavedDefaultToast(true);
    setTimeout(() => setSavedDefaultToast(false), 2500);
  };

  const currentRecords = useMemo(() => {
    return history.filter((item) => {
      if (item.status === 'ERRO') return false;
      if (selectedPeriod !== 'ALL') {
        const itemMonthKey = monthlyGroups.find((g) => g.records.some((r) => r.id === item.id))?.monthKey;
        if (itemMonthKey !== selectedPeriod) return false;
      }
      return true;
    });
  }, [history, selectedPeriod, monthlyGroups]);

  const metrics = useMemo(() => {
    const totalRevenue = currentRecords.reduce((acc, curr) => {
      const val = typeof curr.invoiceValue === 'number' && !isNaN(curr.invoiceValue) ? curr.invoiceValue : 0;
      return acc + val;
    }, 0);
    const totalNotes = currentRecords.length;
    const estimatedTax = totalRevenue * (taxRate / 100);
    const netRevenue = totalRevenue - estimatedTax;
    return { totalRevenue, totalNotes, estimatedTax, netRevenue };
  }, [currentRecords, taxRate]);

  // RBT12 — últimos 12 meses de competência
  const rbt12 = useMemo(() => {
    return monthlyGroups.slice(0, 12).reduce((sum, g) => sum + g.totalValue, 0);
  }, [monthlyGroups]);

  const rbt12Percent = Math.min(100, Math.round((rbt12 / rbt12Limit) * 100));
  const rbt12Remaining = Math.max(0, rbt12Limit - rbt12);
  const effectiveNextBracketRate =
    rbt12 > 180000 ? (((rbt12 * 0.112) - 9360) / rbt12) * 100 : 6.0;

  const activeMonthGroup = useMemo(
    () => monthlyGroups.find((g) => g.monthKey === selectedPeriod),
    [monthlyGroups, selectedPeriod]
  );

  const periodLabel = useMemo(() => {
    if (selectedPeriod === 'ALL') return 'Todo o histórico';
    return activeMonthGroup ? activeMonthGroup.label : selectedPeriod;
  }, [selectedPeriod, activeMonthGroup]);

  const dueInfo = useMemo(() => getDueDateInfo(selectedPeriod), [selectedPeriod]);
  const activeDasStatus = selectedPeriod !== 'ALL' ? dasPayments[selectedPeriod] : undefined;

  const handleToggleDasPaid = (monthKey: string, amount: number) => {
    db.toggleDasPaid(monthKey, taxRate, amount);
    setDasPayments(db.getDasPayments());
  };

  const handleCopySummary = () => {
    const text = `RESUMO DE IMPOSTOS (DAS)
Competência: ${periodLabel}
Notas Fiscais: ${metrics.totalNotes}
Faturamento Bruto: ${formatBRL(metrics.totalRevenue)}
Alíquota: ${taxRate.toFixed(2).replace('.', ',')}%
Imposto Estimado: ${formatBRL(metrics.estimatedTax)}
Sobra Líquida: ${formatBRL(metrics.netRevenue)}
Vencimento: ${dueInfo.label}${activeDasStatus?.paid ? ' (PAGO)' : ''}`;

    navigator.clipboard.writeText(text);
    setCopiedToast(true);
    setTimeout(() => setCopiedToast(false), 2500);
  };

  const handleExportCSV = () => {
    const headers = ['Numero NF', 'Data Emissao', 'Cliente', 'Valor NF', 'Aliquota (%)', 'Imposto Estimado'];
    const rows = currentRecords.map((r) => {
      const val = typeof r.invoiceValue === 'number' && !isNaN(r.invoiceValue) ? r.invoiceValue : 0;
      const noteTax = val * (taxRate / 100);
      return [
        `"${r.invoiceNumber || 'S/N'}"`,
        `"${r.invoiceDate || ''}"`,
        `"${(r.clientName || 'Cliente').replace(/"/g, '""')}"`,
        val.toFixed(2).replace('.', ','),
        taxRate.toFixed(2).replace('.', ','),
        noteTax.toFixed(2).replace('.', ','),
      ].join(';');
    });

    const csvContent = '\uFEFF' + [headers.join(';'), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    triggerBlobDownload(blob, `impostos_${selectedPeriod}.csv`);
  };

  const handleExportAccountantPackage = async () => {
    if (!activeMonthGroup) return;
    setExportingZip(true);
    try {
      const { blob } = await createAccountantPackageZip(activeMonthGroup, taxRate);
      triggerBlobDownload(blob, `Fechamento_${activeMonthGroup.monthKey}_Contador.zip`);
    } catch (err: any) {
      alert('Erro ao gerar pacote do contador: ' + err.message);
    } finally {
      setExportingZip(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-5 text-zinc-900 dark:text-zinc-100">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Impostos &amp; Previsão de DAS
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Projeção de recolhimento para o dia 20 do mês seguinte, controle de pagamento e limite RBT12.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopySummary}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            {copiedToast ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedToast ? 'Copiado' : 'Copiar resumo'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportCSV}
            disabled={currentRecords.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors disabled:opacity-40 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>

          {activeMonthGroup && (
            <button
              type="button"
              id="btn-export-accountant-zip"
              onClick={handleExportAccountantPackage}
              disabled={exportingZip || currentRecords.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-950 transition-colors disabled:opacity-40 cursor-pointer"
            >
              <Package className="w-3.5 h-3.5" />
              <span>{exportingZip ? 'Gerando...' : 'Pacote do Contador (.zip)'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Control Bar */}
      <div className="p-4 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <label htmlFor="select-tax-period-minimal" className="text-xs font-medium text-zinc-500">
            Competência:
          </label>
          <select
            id="select-tax-period-minimal"
            value={selectedPeriod}
            onChange={(e) => setSelectedPeriod(e.target.value)}
            className="bg-[#F7F7F5] dark:bg-[#111317] border border-[#E6E6E1] dark:border-[#262930] rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-900 dark:text-zinc-100 focus:outline-hidden"
          >
            {monthlyGroups.map((group) => (
              <option key={group.monthKey} value={group.monthKey}>
                {group.label} ({group.totalInvoices} {group.totalInvoices === 1 ? 'nota' : 'notas'})
              </option>
            ))}
            <option value="ALL">Todo o Histórico (Acumulado)</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-zinc-500">Alíquota:</span>
          <div className="relative w-20">
            <input
              id="input-tax-rate-minimal"
              type="text"
              inputMode="decimal"
              value={inputRateStr}
              onChange={(e) => handleRateChange(e.target.value)}
              placeholder="6.0"
              className="w-full bg-[#F7F7F5] dark:bg-[#111317] border border-[#E6E6E1] dark:border-[#262930] rounded-lg pl-2.5 pr-6 py-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100 text-right tabular-nums focus:outline-hidden"
            />
            <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-zinc-400">%</span>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {[4, 6, 9, 13.3, 15.5].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setTaxRate(preset)}
                className={`px-2.5 py-1 rounded-md text-xs transition-colors cursor-pointer tabular-nums ${
                  Math.abs(taxRate - preset) < 0.1
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 font-semibold'
                    : 'text-zinc-600 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 font-medium'
                }`}
              >
                {String(preset).replace('.', ',')}%
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleSaveAsDefault}
            title="Salvar esta alíquota como padrão"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <BookmarkCheck className="w-3.5 h-3.5" />
            <span>{savedDefaultToast ? 'Salvo!' : 'Definir padrão'}</span>
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Imposto a pagar */}
        <div className="p-5 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] space-y-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Imposto a Pagar (DAS)
            </span>
            {selectedPeriod !== 'ALL' && (
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium ${
                  activeDasStatus?.paid
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : dueInfo.daysDiff !== null && dueInfo.daysDiff < 0
                    ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                    : 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                }`}
              >
                {activeDasStatus?.paid ? (
                  <>
                    <CheckCircle2 className="w-3 h-3" /> Pago
                  </>
                ) : dueInfo.daysDiff !== null && dueInfo.daysDiff < 0 ? (
                  <>
                    <AlertCircle className="w-3 h-3" /> {dueInfo.statusText}
                  </>
                ) : (
                  <>
                    <Clock className="w-3 h-3" /> {dueInfo.statusText || 'Previsto'}
                  </>
                )}
              </span>
            )}
          </div>

          <div className="text-3xl font-semibold tracking-tight text-amber-700 dark:text-amber-400 tabular-nums">
            {formatBRL(metrics.estimatedTax)}
          </div>

          <div className="pt-2.5 border-t border-[#EFEFEA] dark:border-[#23262E] flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
            <span>
              Alíquota <strong className="text-zinc-800 dark:text-zinc-200">{taxRate.toFixed(1).replace('.', ',')}%</strong> • Venc. {dueInfo.label}
            </span>
            {selectedPeriod !== 'ALL' && metrics.totalNotes > 0 && (
              <button
                type="button"
                id="btn-toggle-das-paid"
                onClick={() => handleToggleDasPaid(selectedPeriod, metrics.estimatedTax)}
                className={`px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer ${
                  activeDasStatus?.paid
                    ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200'
                    : 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 hover:opacity-90'
                }`}
              >
                {activeDasStatus?.paid ? 'Desmarcar pago' : 'Marcar DAS pago'}
              </button>
            )}
          </div>
        </div>

        {/* Faturamento Bruto */}
        <div className="p-5 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] space-y-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Faturamento Bruto
            </span>
            <Calculator className="w-4 h-4 text-zinc-400" />
          </div>

          <div className="text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 tabular-nums">
            {formatBRL(metrics.totalRevenue)}
          </div>

          <div className="pt-2.5 border-t border-[#EFEFEA] dark:border-[#23262E] flex items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
            <span>
              <strong className="text-zinc-800 dark:text-zinc-200 tabular-nums">{metrics.totalNotes}</strong>{' '}
              {metrics.totalNotes === 1 ? 'nota emitida' : 'notas emitidas'}
            </span>
            <span className="truncate">{periodLabel}</span>
          </div>
        </div>

        {/* Sobra Líquida */}
        <div className="p-5 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] space-y-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Sobra Líquida
            </span>
            <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 tabular-nums">
              {(100 - taxRate).toFixed(1).replace('.', ',')}% livre
            </span>
          </div>

          <div className="text-3xl font-semibold tracking-tight text-emerald-700 dark:text-emerald-400 tabular-nums">
            {formatBRL(metrics.netRevenue)}
          </div>

          <div className="pt-2.5 border-t border-[#EFEFEA] dark:border-[#23262E] flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
            <span>Disponível após provisão do imposto</span>
          </div>
        </div>
      </div>

      {/* Monitor RBT12 + Proporção */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-zinc-900 dark:text-zinc-100">
              Monitor RBT12 (Últimos 12 meses)
            </span>
            <span className="text-zinc-600 dark:text-zinc-300 tabular-nums font-medium">
              {formatBRL(rbt12)} / {formatBRL(rbt12Limit)} ({rbt12Percent}%)
            </span>
          </div>
          <div className="w-full h-2 bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                rbt12Percent >= 90
                  ? 'bg-amber-500'
                  : 'bg-zinc-900 dark:bg-zinc-200'
              }`}
              style={{ width: `${Math.max(2, rbt12Percent)}%` }}
            />
          </div>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            {rbt12 <= rbt12Limit
              ? `Margem de ${formatBRL(rbt12Remaining)} antes de atingir o limite configurado (Faixa 1 — 6%).`
              : `Limite ultrapassado. Alíquota efetiva estimada no Anexo III Faixa 2: ${effectiveNextBracketRate
                  .toFixed(2)
                  .replace('.', ',')}%.`}
          </p>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-zinc-900 dark:text-zinc-100">
              Distribuição do Período
            </span>
            <span className="text-[11px] text-zinc-500 tabular-nums">
              Imposto {taxRate.toFixed(1).replace('.', ',')}% vs. Líquido {(100 - taxRate).toFixed(1).replace('.', ',')}%
            </span>
          </div>
          <div className="w-full h-2 bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden flex">
            <div
              className="h-full bg-amber-500 transition-all duration-300"
              style={{ width: `${Math.min(Math.max(taxRate, 2), 98)}%` }}
            />
            <div
              className="h-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${100 - Math.min(Math.max(taxRate, 2), 98)}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
            <span>Provisão DAS: {formatBRL(metrics.estimatedTax)}</span>
            <span>Líquido: {formatBRL(metrics.netRevenue)}</span>
          </div>
        </div>
      </div>

      {/* Tabs & Table */}
      <div className="space-y-3">
        <div className="flex items-center justify-between border-b border-[#E6E6E1] dark:border-[#262930] pb-2">
          <div className="flex items-center gap-5 text-xs font-medium">
            <button
              type="button"
              onClick={() => setViewTab('invoices')}
              className={`pb-2 -mb-2 border-b-2 transition-colors cursor-pointer ${
                viewTab === 'invoices'
                  ? 'border-zinc-900 dark:border-zinc-100 text-zinc-900 dark:text-zinc-100 font-semibold'
                  : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
              }`}
            >
              Notas deste período ({currentRecords.length})
            </button>
            <button
              type="button"
              onClick={() => setViewTab('monthly')}
              className={`pb-2 -mb-2 border-b-2 transition-colors cursor-pointer ${
                viewTab === 'monthly'
                  ? 'border-zinc-900 dark:border-zinc-100 text-zinc-900 dark:text-zinc-100 font-semibold'
                  : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
              }`}
            >
              Competências ({monthlyGroups.length})
            </button>
          </div>
        </div>

        {viewTab === 'invoices' ? (
          <div className="rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] overflow-hidden">
            {currentRecords.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-500">
                Nenhuma nota encontrada para {periodLabel}.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF9F7] dark:bg-[#1B1E24] border-b border-[#E6E6E1] dark:border-[#262930] text-[11px] text-zinc-500 font-medium uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-2.5">NF</th>
                      <th className="px-4 py-2.5">Emissão</th>
                      <th className="px-4 py-2.5">Cliente</th>
                      <th className="px-4 py-2.5 text-right">Valor</th>
                      <th className="px-4 py-2.5 text-right">Imposto</th>
                      <th className="px-4 py-2.5 text-right">Líquido</th>
                      <th className="px-4 py-2.5 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEFEA] dark:divide-[#23262E]">
                    {currentRecords.map((item) => {
                      const val = typeof item.invoiceValue === 'number' && !isNaN(item.invoiceValue) ? item.invoiceValue : 0;
                      const noteTax = val * (taxRate / 100);
                      const noteNet = val - noteTax;
                      return (
                        <tr key={item.id} className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/35">
                          <td className="px-4 py-2.5 font-mono font-medium text-zinc-900 dark:text-zinc-100">
                            {item.invoiceNumber || 'S/N'}
                          </td>
                          <td className="px-4 py-2.5 text-zinc-500 font-mono text-[11px] tabular-nums">
                            {item.invoiceDate || '-'}
                          </td>
                          <td className="px-4 py-2.5">
                            <span className="font-medium text-zinc-800 dark:text-zinc-200 truncate max-w-[220px] block">
                              {item.clientName || 'Cliente não identificado'}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right font-medium text-zinc-900 dark:text-zinc-100 tabular-nums">
                            {formatBRL(val)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                            {formatBRL(noteTax)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                            {formatBRL(noteNet)}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => onViewInvoiceDetails(item)}
                              className="text-[11px] font-medium text-zinc-700 dark:text-zinc-300 hover:underline cursor-pointer"
                            >
                              Detalhes
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] overflow-hidden">
            {monthlyGroups.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-500">
                Nenhum histórico mensal disponível.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF9F7] dark:bg-[#1B1E24] border-b border-[#E6E6E1] dark:border-[#262930] text-[11px] text-zinc-500 font-medium uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-2.5">Competência</th>
                      <th className="px-4 py-2.5 text-center">Notas</th>
                      <th className="px-4 py-2.5 text-right">Faturamento</th>
                      <th className="px-4 py-2.5 text-right">Imposto ({taxRate}%)</th>
                      <th className="px-4 py-2.5 text-right">Líquido</th>
                      <th className="px-4 py-2.5 text-center">Status DAS</th>
                      <th className="px-4 py-2.5 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEFEA] dark:divide-[#23262E]">
                    {monthlyGroups.map((group) => {
                      const mTax = group.totalValue * (taxRate / 100);
                      const mNet = group.totalValue - mTax;
                      const isSelected = selectedPeriod === group.monthKey;
                      const isPaid = Boolean(dasPayments[group.monthKey]?.paid);

                      return (
                        <tr
                          key={group.monthKey}
                          className={
                            isSelected
                              ? 'bg-zinc-100/70 dark:bg-zinc-800/50'
                              : 'hover:bg-zinc-50/80 dark:hover:bg-zinc-800/30'
                          }
                        >
                          <td className="px-4 py-2.5 font-medium text-zinc-900 dark:text-zinc-100">
                            {group.label}
                          </td>
                          <td className="px-4 py-2.5 text-center text-zinc-500 tabular-nums">
                            {group.totalInvoices}
                          </td>
                          <td className="px-4 py-2.5 text-right font-medium text-zinc-900 dark:text-zinc-100 tabular-nums">
                            {group.totalValueFormatted}
                          </td>
                          <td className="px-4 py-2.5 text-right font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                            {formatBRL(mTax)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                            {formatBRL(mNet)}
                          </td>
                          <td className="px-4 py-2.5 text-center">
                            <button
                              type="button"
                              onClick={() => handleToggleDasPaid(group.monthKey, mTax)}
                              className={`px-2 py-0.5 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
                                isPaid
                                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 hover:bg-zinc-200'
                              }`}
                            >
                              {isPaid ? 'Pago' : 'Em aberto'}
                            </button>
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedPeriod(group.monthKey);
                                setViewTab('invoices');
                              }}
                              className="text-[11px] font-medium text-zinc-700 dark:text-zinc-300 hover:underline cursor-pointer"
                            >
                              Filtrar notas
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      <p className="text-[11px] text-zinc-400 text-center pt-1">
        Estimativa gerencial baseada nas notas fiscais processadas. A guia oficial do DAS deve ser conferida com seu contador.
      </p>
    </div>
  );
};
