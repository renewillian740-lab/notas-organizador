import React, { useState, useEffect, useMemo } from 'react';
import {
  History,
  Search,
  Download,
  Trash2,
  FileText,
  CheckCircle2,
  Eye,
  RefreshCw,
  Sparkles,
  Edit2,
  X,
  ChevronDown,
  ChevronUp,
  CircleDollarSign,
} from 'lucide-react';
import { HistoryRecord } from '../types';
import { db } from '../services/db';
import { PdfViewerModal } from './PdfViewerModal';
import { formatCNPJ, cleanCNPJ } from '../utils/cnpjValidator';
import { parseMonetaryValue } from '../services/pdfExtractor';
import {
  groupHistoryByMonth,
  parseYearMonthFromRecord,
  formatBRL,
} from '../utils/monthUtils';
import { triggerBlobDownload } from '../services/fileOrganizer';

interface HistoryPageProps {
  onViewInvoiceDetails: (record: HistoryRecord) => void;
  onOpenResetModal?: () => void;
  onDataChanged?: () => void;
}

export const HistoryPage: React.FC<HistoryPageProps> = ({
  onViewInvoiceDetails,
  onOpenResetModal,
  onDataChanged,
}) => {
  const [history, setHistory] = useState<HistoryRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [selectedPayment, setSelectedPayment] = useState<'ALL' | 'PAID' | 'OPEN'>('ALL');
  const [selectedClient, setSelectedClient] = useState<string>('ALL');
  const [selectedMonth, setSelectedMonth] = useState<string>('ALL');
  const [groupByMonth, setGroupByMonth] = useState<boolean>(false);
  const [collapsedMonths, setCollapsedMonths] = useState<Record<string, boolean>>({});
  const [selectedPdfToView, setSelectedPdfToView] = useState<HistoryRecord | null>(null);
  const [loading, setLoading] = useState(false);
  const [fixing, setFixing] = useState(false);
  const [fixSuccessMessage, setFixSuccessMessage] = useState<string | null>(null);

  // Modal de edição manual de registro
  const [editingItem, setEditingItem] = useState<HistoryRecord | null>(null);
  const [editClientName, setEditClientName] = useState('');
  const [editCnpj, setEditCnpj] = useState('');
  const [editInvoiceNumber, setEditInvoiceNumber] = useState('');
  const [editInvoiceDate, setEditInvoiceDate] = useState('');
  const [editInvoiceValue, setEditInvoiceValue] = useState('');

  const loadHistory = async () => {
    setLoading(true);
    const records = await db.fetchRemoteHistory();
    setHistory(records);
    setLoading(false);
  };

  useEffect(() => {
    void loadHistory();
  }, []);

  const issuerCnpj = cleanCNPJ(db.getSettings().issuerCnpj || '47042028000155');
  const hasMisidentifiedNotes = history.some(
    (h) =>
      h.clientName.toUpperCase().includes('RENE WILLIAN') ||
      (issuerCnpj && h.cleanCnpj === issuerCnpj) ||
      h.clientName === 'CLIENTE_DESCONHECIDO'
  );

  const handleAutoFixAll = () => {
    setFixing(true);
    try {
      const result = db.reprocessAndFixAllHistory();
      setFixSuccessMessage(result.message);
      void loadHistory();
      onDataChanged?.();
      setTimeout(() => setFixSuccessMessage(null), 6000);
    } catch (e: any) {
      alert('Erro ao reprocessar notas: ' + e.message);
    } finally {
      setFixing(false);
    }
  };

  const handleOpenEdit = (item: HistoryRecord) => {
    setEditingItem(item);
    setEditClientName(item.clientName);
    setEditCnpj(item.cnpj || '');
    setEditInvoiceNumber(item.invoiceNumber || '');
    setEditInvoiceDate(item.invoiceDate || '');
    setEditInvoiceValue(
      item.invoiceValue ? item.invoiceValue.toFixed(2).replace('.', ',') : ''
    );
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;

    const parsedVal = parseMonetaryValue(editInvoiceValue);
    const numVal = parsedVal !== null ? parsedVal : NaN;
    const valFormatted = !isNaN(numVal) ? formatBRL(numVal) : editingItem.invoiceValueFormatted;

    const cleanC = cleanCNPJ(editCnpj);
    const formattedC = cleanC.length === 14 ? formatCNPJ(cleanC) : editCnpj;

    const updated = db.updateHistoryRecord(editingItem.id, {
      clientName: editClientName.trim() || editingItem.clientName,
      cnpj: formattedC,
      cleanCnpj: cleanC,
      invoiceNumber: editInvoiceNumber.trim() || editingItem.invoiceNumber,
      invoiceDate: editInvoiceDate.trim() || editingItem.invoiceDate,
      invoiceValue: !isNaN(numVal) ? numVal : editingItem.invoiceValue,
      invoiceValueFormatted: valFormatted,
      status: 'PROCESSADO',
    });

    if (updated) {
      if (editClientName.trim()) {
        db.addOrUpdateClient({
          cnpj: formattedC || '00.000.000/0000-00',
          customName: editClientName.trim(),
          razaoSocial: editClientName.trim(),
        });
      }
      void loadHistory();
      onDataChanged?.();
      setEditingItem(null);
    }
  };

  const handleClearHistory = () => {
    if (window.confirm('Tem certeza que deseja limpar todo o histórico de processamento?')) {
      db.clearHistory();
      setHistory([]);
      onDataChanged?.();
    }
  };

  const handleDeleteRecord = (id: string, fileName: string) => {
    if (window.confirm(`Deseja excluir a nota "${fileName}" individualmente?`)) {
      db.deleteHistoryRecord(id);
      void loadHistory();
      onDataChanged?.();
    }
  };

  const handleTogglePaid = (id: string) => {
    db.toggleInvoicePaid(id);
    void loadHistory();
    onDataChanged?.();
  };

  const handleExportCSV = () => {
    const recordsToExport = filteredHistory.length > 0 ? filteredHistory : history;
    if (recordsToExport.length === 0) return;

    const headers = [
      'Data Processamento',
      'Arquivo Original',
      'Arquivo Gerado',
      'Cliente (Tomador)',
      'CNPJ / CPF',
      'Numero Nota',
      'Data Emissao',
      'Valor Formatado',
      'Valor Numerico (R$)',
      'Recebida',
      'Status',
      'Caminho Destino',
    ];

    const rows = recordsToExport.map((h) => [
      h.processedAt ? new Date(h.processedAt).toLocaleString('pt-BR') : '',
      `"${h.originalFileName.replace(/"/g, '""')}"`,
      `"${h.generatedFileName.replace(/"/g, '""')}"`,
      `"${h.clientName.replace(/"/g, '""')}"`,
      h.cnpj,
      h.invoiceNumber,
      h.invoiceDate,
      `"${h.invoiceValueFormatted}"`,
      (h.invoiceValue || 0).toFixed(2).replace('.', ','),
      h.isPaid ? 'Sim' : 'Em aberto',
      h.status,
      `"${(h.targetPath || '').replace(/"/g, '""')}"`,
    ]);

    const totalVal = recordsToExport.reduce((acc, h) => acc + (h.invoiceValue || 0), 0);
    const avgVal = recordsToExport.length > 0 ? totalVal / recordsToExport.length : 0;

    const summaryRows = [
      [],
      ['--- RESUMO CONSOLIDADO ---'],
      ['Total de Notas', String(recordsToExport.length)],
      ['Valor Total Faturado', totalVal.toFixed(2).replace('.', ',')],
      ['Ticket Medio', avgVal.toFixed(2).replace('.', ',')],
      ['Competencia / Filtro', selectedMonth !== 'ALL' ? selectedMonth : 'Todos os meses'],
    ];

    const csvContent =
      '\uFEFF' +
      [
        headers.join(';'),
        ...rows.map((e) => e.join(';')),
        ...summaryRows.map((e) => e.join(';')),
      ].join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const monthSuffix = selectedMonth !== 'ALL' ? `_${selectedMonth}` : '';
    triggerBlobDownload(
      blob,
      `historico_notas_fiscais${monthSuffix}_${new Date().toISOString().slice(0, 10)}.csv`
    );
  };

  const uniqueClients = Array.from(new Set(history.map((h) => h.clientName))).filter(Boolean);
  const allMonthlyGroups = useMemo(() => groupHistoryByMonth(history), [history]);

  const filteredHistory = useMemo(() => {
    return history.filter((item) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        item.originalFileName.toLowerCase().includes(q) ||
        item.generatedFileName.toLowerCase().includes(q) ||
        item.clientName.toLowerCase().includes(q) ||
        (item.cnpj && item.cnpj.includes(searchQuery)) ||
        (item.invoiceNumber && item.invoiceNumber.includes(searchQuery));

      const matchesStatus = selectedStatus === 'ALL' || item.status === selectedStatus;
      const matchesPayment =
        selectedPayment === 'ALL' ||
        (selectedPayment === 'PAID' ? Boolean(item.isPaid) : !item.isPaid);
      const matchesClient = selectedClient === 'ALL' || item.clientName === selectedClient;
      const recordMonth = parseYearMonthFromRecord(item).monthKey;
      const matchesMonth = selectedMonth === 'ALL' || recordMonth === selectedMonth;

      return matchesSearch && matchesStatus && matchesPayment && matchesClient && matchesMonth;
    });
  }, [history, searchQuery, selectedStatus, selectedPayment, selectedClient, selectedMonth]);

  const totalFilteredValue = useMemo(
    () => filteredHistory.reduce((sum, h) => sum + (h.invoiceValue || 0), 0),
    [filteredHistory]
  );

  const paidFilteredValue = useMemo(
    () => filteredHistory.filter((h) => h.isPaid).reduce((sum, h) => sum + (h.invoiceValue || 0), 0),
    [filteredHistory]
  );

  const averageFilteredValue = useMemo(
    () => (filteredHistory.length > 0 ? totalFilteredValue / filteredHistory.length : 0),
    [filteredHistory, totalFilteredValue]
  );

  const filteredMonthlyGroups = useMemo(
    () => groupHistoryByMonth(filteredHistory),
    [filteredHistory]
  );

  const toggleMonthCollapse = (monthKey: string) => {
    setCollapsedMonths((prev) => ({
      ...prev,
      [monthKey]: !prev[monthKey],
    }));
  };

  const getStatusBadge = (status: string, isPaid?: boolean) => {
    if (isPaid) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          Recebida
        </span>
      );
    }
    switch (status) {
      case 'PROCESSADO':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium bg-zinc-100 text-zinc-700 border border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700">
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

  const renderInvoiceRow = (item: HistoryRecord) => (
    <tr key={item.id} className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/35 transition-colors">
      <td className="py-2.5 px-4 max-w-xs">
        <span
          className="font-medium text-zinc-900 dark:text-zinc-100 block truncate"
          title={item.generatedFileName}
        >
          {item.generatedFileName}
        </span>
        <span
          className="text-[11px] text-zinc-500 font-mono block truncate"
          title={item.originalFileName}
        >
          {item.originalFileName}
        </span>
      </td>
      <td className="py-2.5 px-4">
        <span className="font-medium text-zinc-800 dark:text-zinc-200 block truncate max-w-[200px]">
          {item.clientName}
        </span>
        {item.clientName.toUpperCase().includes('RENE WILLIAN') && (
          <span className="text-[10px] text-amber-700 dark:text-amber-400 font-medium block">
            Emissor atribuído
          </span>
        )}
      </td>
      <td className="py-2.5 px-4 font-mono text-zinc-500 dark:text-zinc-400 text-[11px]">
        {item.cnpj || '-'}
      </td>
      <td className="py-2.5 px-4 font-mono text-zinc-700 dark:text-zinc-300">
        {item.invoiceNumber || 'S/N'}
      </td>
      <td className="py-2.5 px-4 text-zinc-600 dark:text-zinc-400 font-mono text-[11px] tabular-nums">
        {item.invoiceDate}
      </td>
      <td className="py-2.5 px-4 text-right font-medium text-zinc-900 dark:text-zinc-100 tabular-nums">
        {item.invoiceValueFormatted}
      </td>
      <td className="py-2.5 px-4">{getStatusBadge(item.status, item.isPaid)}</td>
      <td className="py-2.5 px-4 text-right">
        <div className="flex items-center justify-end gap-1">
          <button
            id={`btn-toggle-paid-${item.id}`}
            onClick={() => handleTogglePaid(item.id)}
            className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors inline-flex items-center gap-1 cursor-pointer ${
              item.isPaid
                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100'
                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
            }`}
            title={item.isPaid ? 'Marcar como em aberto' : 'Marcar como recebida'}
          >
            <CircleDollarSign className="w-3 h-3" /> {item.isPaid ? 'Recebida' : 'Receber'}
          </button>
          <button
            id={`btn-edit-history-${item.id}`}
            onClick={() => handleOpenEdit(item)}
            className="px-2 py-1 rounded-md text-[11px] font-medium text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors inline-flex items-center gap-1 cursor-pointer"
            title="Editar dados"
          >
            <Edit2 className="w-3 h-3" /> Editar
          </button>
          <button
            id={`btn-view-pdf-history-${item.id}`}
            onClick={() => setSelectedPdfToView(item)}
            className="px-2 py-1 rounded-md text-[11px] font-medium text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors inline-flex items-center gap-1 cursor-pointer"
            title="Visualizar PDF"
          >
            <FileText className="w-3 h-3" /> PDF
          </button>
          <button
            id={`btn-view-history-detail-${item.id}`}
            onClick={() => onViewInvoiceDetails(item)}
            className="px-2 py-1 rounded-md text-[11px] font-medium text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors inline-flex items-center gap-1 cursor-pointer"
          >
            <Eye className="w-3 h-3" /> Ver
          </button>
          <button
            id={`btn-delete-history-${item.id}`}
            onClick={() => handleDeleteRecord(item.id, item.originalFileName)}
            className="p-1 rounded-md text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
            title="Excluir nota"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </td>
    </tr>
  );

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-5 text-zinc-900 dark:text-zinc-100">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Histórico de Notas
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Registro completo das notas processadas, recebimentos e exportação.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {hasMisidentifiedNotes && (
            <button
              id="btn-reprocess-fix-history"
              onClick={handleAutoFixAll}
              disabled={fixing || history.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-800 dark:text-zinc-200 bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] hover:bg-zinc-50 transition-colors disabled:opacity-40 cursor-pointer"
            >
              <Sparkles className={`w-3.5 h-3.5 ${fixing ? 'animate-spin' : ''}`} />
              <span>{fixing ? 'Reidentificando...' : 'Reidentificar'}</span>
            </button>
          )}

          <button
            onClick={() => void loadHistory()}
            title="Recarregar"
            className="p-1.5 rounded-lg border border-[#E6E6E1] dark:border-[#262930] text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white bg-white dark:bg-[#16181D] transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            id="btn-export-history-csv"
            onClick={handleExportCSV}
            disabled={history.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors disabled:opacity-40 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar CSV</span>
          </button>

          <button
            id="btn-clear-history"
            onClick={() => {
              if (onOpenResetModal) onOpenResetModal();
              else handleClearHistory();
            }}
            disabled={history.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 bg-white dark:bg-[#16181D] border border-rose-200 dark:border-rose-900/50 transition-colors disabled:opacity-40 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Limpar</span>
          </button>
        </div>
      </div>

      {fixSuccessMessage && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 flex items-center justify-between text-xs text-emerald-900 dark:text-emerald-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{fixSuccessMessage}</span>
          </div>
          <button onClick={() => setFixSuccessMessage(null)} className="p-0.5 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] space-y-1">
          <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Notas filtradas
          </span>
          <div className="text-2xl font-semibold tracking-tight tabular-nums">
            {filteredHistory.length}
          </div>
          <span className="text-[11px] text-zinc-500 block">de {history.length} no total</span>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] space-y-1">
          <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Faturamento filtrado
          </span>
          <div className="text-2xl font-semibold tracking-tight tabular-nums">
            {formatBRL(totalFilteredValue)}
          </div>
          <span className="text-[11px] text-zinc-500 block">Soma das notas exibidas</span>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] space-y-1">
          <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Recebido / Em aberto
          </span>
          <div className="text-2xl font-semibold tracking-tight text-emerald-700 dark:text-emerald-400 tabular-nums">
            {formatBRL(paidFilteredValue)}
          </div>
          <span className="text-[11px] text-zinc-500 block tabular-nums">
            Em aberto: {formatBRL(Math.max(0, totalFilteredValue - paidFilteredValue))}
          </span>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] space-y-1">
          <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Ticket médio
          </span>
          <div className="text-2xl font-semibold tracking-tight tabular-nums">
            {formatBRL(averageFilteredValue)}
          </div>
          <span className="text-[11px] text-zinc-500 block">Média por nota</span>
        </div>
      </div>

      {/* Filters */}
      <div className="p-3.5 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              id="input-search-history"
              type="text"
              placeholder="Pesquisar nota ou cliente..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-[#E6E6E1] dark:border-[#262930] bg-[#F7F7F5] dark:bg-[#111317] text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-hidden"
            />
          </div>

          <select
            id="select-history-month-filter"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[#E6E6E1] dark:border-[#262930] bg-[#F7F7F5] dark:bg-[#111317] text-zinc-900 dark:text-zinc-100 focus:outline-hidden"
          >
            <option value="ALL">Todos os meses ({allMonthlyGroups.length})</option>
            {allMonthlyGroups.map((group) => (
              <option key={group.monthKey} value={group.monthKey}>
                {group.label} ({group.totalInvoices})
              </option>
            ))}
          </select>

          <select
            id="select-history-client-filter"
            value={selectedClient}
            onChange={(e) => setSelectedClient(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[#E6E6E1] dark:border-[#262930] bg-[#F7F7F5] dark:bg-[#111317] text-zinc-900 dark:text-zinc-100 focus:outline-hidden"
          >
            <option value="ALL">Todos os clientes</option>
            {uniqueClients.map((client) => (
              <option key={client} value={client}>
                {client}
              </option>
            ))}
          </select>

          <select
            id="select-history-status-filter"
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[#E6E6E1] dark:border-[#262930] bg-[#F7F7F5] dark:bg-[#111317] text-zinc-900 dark:text-zinc-100 focus:outline-hidden"
          >
            <option value="ALL">Todos os status</option>
            <option value="PROCESSADO">Processados</option>
            <option value="REVISAR">Revisão</option>
            <option value="ERRO">Erros</option>
          </select>

          <select
            id="select-history-payment-filter"
            value={selectedPayment}
            onChange={(e) => setSelectedPayment(e.target.value as 'ALL' | 'PAID' | 'OPEN')}
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[#E6E6E1] dark:border-[#262930] bg-[#F7F7F5] dark:bg-[#111317] text-zinc-900 dark:text-zinc-100 focus:outline-hidden"
          >
            <option value="ALL">Recebimento: Todos</option>
            <option value="PAID">Somente recebidas</option>
            <option value="OPEN">Em aberto</option>
          </select>
        </div>

        <div className="flex items-center justify-between pt-2.5 border-t border-[#EFEFEA] dark:border-[#23262E] text-xs">
          <div className="text-zinc-500">
            Mostrando {filteredHistory.length} de {history.length} notas
          </div>

          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-800">
            <button
              type="button"
              id="btn-view-flat"
              onClick={() => setGroupByMonth(false)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                !groupByMonth
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              Lista contínua
            </button>
            <button
              type="button"
              id="btn-view-grouped"
              onClick={() => setGroupByMonth(true)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                groupByMonth
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              Agrupado por mês
            </button>
          </div>
        </div>
      </div>

      {/* Content */}
      {groupByMonth ? (
        <div className="space-y-3.5">
          {filteredMonthlyGroups.length > 0 ? (
            filteredMonthlyGroups.map((group) => {
              const isCollapsed = Boolean(collapsedMonths[group.monthKey]);
              return (
                <div
                  key={group.monthKey}
                  className="bg-white dark:bg-[#16181D] rounded-xl border border-[#E6E6E1] dark:border-[#262930] overflow-hidden"
                >
                  <div
                    onClick={() => toggleMonthCollapse(group.monthKey)}
                    className="px-4 py-3 bg-[#FAF9F7] dark:bg-[#1B1E24] border-b border-[#E6E6E1] dark:border-[#262930] flex items-center justify-between cursor-pointer hover:bg-zinc-100/70 dark:hover:bg-zinc-800/60 transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-xs">{group.label}</span>
                      <span className="text-xs text-zinc-500">
                        · {group.totalInvoices} {group.totalInvoices === 1 ? 'nota' : 'notas'}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-semibold text-xs tabular-nums">
                        {group.totalValueFormatted}
                      </span>
                      {isCollapsed ? (
                        <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
                      ) : (
                        <ChevronUp className="w-3.5 h-3.5 text-zinc-400" />
                      )}
                    </div>
                  </div>

                  {!isCollapsed && (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#FAF9F7]/60 dark:bg-[#1B1E24]/60 border-b border-[#E6E6E1] dark:border-[#262930] text-zinc-500 font-medium uppercase tracking-wider text-[11px]">
                          <tr>
                            <th className="py-2.5 px-4">Arquivo</th>
                            <th className="py-2.5 px-4">Cliente</th>
                            <th className="py-2.5 px-4">CNPJ</th>
                            <th className="py-2.5 px-4">NF</th>
                            <th className="py-2.5 px-4">Emissão</th>
                            <th className="py-2.5 px-4 text-right">Valor</th>
                            <th className="py-2.5 px-4">Status</th>
                            <th className="py-2.5 px-4 text-right">Ações</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EFEFEA] dark:divide-[#23262E]">
                          {group.records.map((item) => renderInvoiceRow(item))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })
          ) : (
            <div className="p-12 text-center bg-white dark:bg-[#16181D] rounded-xl border border-[#E6E6E1] dark:border-[#262930] text-zinc-500 text-xs">
              Nenhum registro encontrado para os filtros selecionados.
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white dark:bg-[#16181D] rounded-xl border border-[#E6E6E1] dark:border-[#262930] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF9F7] dark:bg-[#1B1E24] border-b border-[#E6E6E1] dark:border-[#262930] text-zinc-500 dark:text-zinc-400 font-medium uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-2.5 px-4">Arquivo</th>
                  <th className="py-2.5 px-4">Cliente</th>
                  <th className="py-2.5 px-4">CNPJ</th>
                  <th className="py-2.5 px-4">NF</th>
                  <th className="py-2.5 px-4">Emissão</th>
                  <th className="py-2.5 px-4 text-right">Valor</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEFEA] dark:divide-[#23262E]">
                {filteredHistory.length > 0 ? (
                  filteredHistory.map((item) => renderInvoiceRow(item))
                ) : (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-zinc-500">
                      <History className="w-6 h-6 mx-auto mb-2 opacity-30" />
                      <p className="font-medium text-xs">Nenhum registro no histórico.</p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal de Edição */}
      {editingItem && (
        <div className="fixed inset-0 z-50 bg-zinc-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#16181D] rounded-xl shadow-2xl border border-[#E6E6E1] dark:border-[#262930] max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#E6E6E1] dark:border-[#262930]">
              <h3 className="font-semibold text-sm">Editar Dados da Nota</h3>
              <button
                onClick={() => setEditingItem(null)}
                className="p-1 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Nome do Cliente / Tomador *
                </label>
                <input
                  type="text"
                  required
                  value={editClientName}
                  onChange={(e) => setEditClientName(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-[#E6E6E1] dark:border-[#262930] bg-[#F7F7F5] dark:bg-[#111317] font-semibold uppercase focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  CNPJ ou CPF do Cliente
                </label>
                <input
                  type="text"
                  value={editCnpj}
                  onChange={(e) => setEditCnpj(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-[#E6E6E1] dark:border-[#262930] bg-[#F7F7F5] dark:bg-[#111317] font-mono focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Número NF
                  </label>
                  <input
                    type="text"
                    value={editInvoiceNumber}
                    onChange={(e) => setEditInvoiceNumber(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-[#E6E6E1] dark:border-[#262930] bg-[#F7F7F5] dark:bg-[#111317] font-mono focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Emissão
                  </label>
                  <input
                    type="text"
                    value={editInvoiceDate}
                    onChange={(e) => setEditInvoiceDate(e.target.value)}
                    placeholder="DD/MM/AAAA"
                    className="w-full px-3 py-1.5 rounded-lg border border-[#E6E6E1] dark:border-[#262930] bg-[#F7F7F5] dark:bg-[#111317] focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Valor Total (R$)
                </label>
                <input
                  type="text"
                  value={editInvoiceValue}
                  onChange={(e) => setEditInvoiceValue(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-[#E6E6E1] dark:border-[#262930] bg-[#F7F7F5] dark:bg-[#111317] font-mono focus:outline-hidden"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-[#E6E6E1] dark:border-[#262930]">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 hover:opacity-90 cursor-pointer"
                >
                  Salvar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {selectedPdfToView && (
        <PdfViewerModal item={selectedPdfToView} onClose={() => setSelectedPdfToView(null)} />
      )}
    </div>
  );
};
