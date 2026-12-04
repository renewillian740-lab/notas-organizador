import React, { useState, useEffect, Suspense, lazy } from 'react';
import { Sidebar, AppTabId } from './components/Sidebar';
import { Dashboard } from './components/Dashboard';
import { db } from './services/db';
import { HistoryRecord } from './types';
import { RefreshCw, Menu, FolderKanban } from 'lucide-react';

// Code Splitting via React.lazy - Carregamento dinâmico sob demanda
const ProcessInvoices = lazy(() =>
  import('./components/ProcessInvoices').then((m) => ({ default: m.ProcessInvoices }))
);
const MonthlyOverviewPage = lazy(() =>
  import('./components/MonthlyOverviewPage').then((m) => ({ default: m.MonthlyOverviewPage }))
);
const TaxEstimationPage = lazy(() =>
  import('./components/TaxEstimationPage').then((m) => ({ default: m.TaxEstimationPage }))
);
const UploadDataPage = lazy(() =>
  import('./components/UploadDataPage').then((m) => ({ default: m.UploadDataPage }))
);
const ClientsPage = lazy(() =>
  import('./components/ClientsPage').then((m) => ({ default: m.ClientsPage }))
);
const HistoryPage = lazy(() =>
  import('./components/HistoryPage').then((m) => ({ default: m.HistoryPage }))
);
const SettingsPage = lazy(() =>
  import('./components/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const InvoiceDetailModal = lazy(() =>
  import('./components/InvoiceDetailModal').then((m) => ({ default: m.InvoiceDetailModal }))
);
const ResetModal = lazy(() =>
  import('./components/ResetModal').then((m) => ({ default: m.ResetModal }))
);

const TAB_TITLES: Record<AppTabId, string> = {
  dashboard: 'Dashboard',
  monthly: 'Visão Mensal',
  taxes: 'Impostos (DAS)',
  process: 'Organizar Pastas',
  upload: 'Importar Lote',
  clients: 'Clientes',
  history: 'Histórico',
  settings: 'Configurações',
};

function PageLoadingFallback() {
  return (
    <div className="flex-1 flex items-center justify-center p-12 text-zinc-400">
      <div className="flex items-center gap-2.5 text-xs font-medium text-zinc-500">
        <RefreshCw className="w-4 h-4 animate-spin text-zinc-700 dark:text-zinc-300" />
        <span>Carregando módulo...</span>
      </div>
    </div>
  );
}

export default function App() {
  const [currentTab, setCurrentTab] = useState<AppTabId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [clientsCount, setClientsCount] = useState(0);
  const [historyCount, setHistoryCount] = useState(0);
  const [totalLifetime, setTotalLifetime] = useState(0);
  const [processedLifetime, setProcessedLifetime] = useState(0);
  const [pendingLifetime, setPendingLifetime] = useState(0);
  const [recentHistory, setRecentHistory] = useState<HistoryRecord[]>([]);

  const [selectedDetailRecord, setSelectedDetailRecord] = useState<HistoryRecord | null>(null);
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);

  const refreshGlobalState = () => {
    const clients = db.getClients();
    const history = db.getHistory();

    setClientsCount(clients.length);
    setHistoryCount(history.length);
    setTotalLifetime(history.length);
    setProcessedLifetime(history.filter((h) => h.status === 'PROCESSADO').length);
    setPendingLifetime(history.filter((h) => h.status === 'REVISAR' || h.status === 'PENDENTE').length);
    setRecentHistory(history);
  };

  useEffect(() => {
    refreshGlobalState();

    Promise.all([db.fetchRemoteClients(), db.fetchRemoteHistory()]).then(() => {
      refreshGlobalState();
    });
  }, []);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#F7F7F5] dark:bg-[#0B0C0E] text-zinc-900 dark:text-zinc-100">
      {/* Sidebar Desktop + Drawer Mobile */}
      <Sidebar
        currentTab={currentTab}
        onSelectTab={setCurrentTab}
        onOpenResetModal={() => setIsResetModalOpen(true)}
        pendingReviewCount={pendingLifetime}
        clientsCount={clientsCount}
        historyCount={historyCount}
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
      />

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Compact Mobile Header (< lg) */}
        <header className="lg:hidden h-13 px-4 border-b border-[#E5E5E0] dark:border-[#262930] bg-[#F1F1EE] dark:bg-[#111317] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              id="btn-mobile-menu"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir navegação"
              className="p-1.5 -ml-1.5 rounded-lg text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-semibold text-sm text-zinc-900 dark:text-zinc-100 truncate">
              {TAB_TITLES[currentTab]}
            </span>
          </div>

          {currentTab !== 'process' && (
            <button
              type="button"
              onClick={() => setCurrentTab('process')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 cursor-pointer shrink-0"
            >
              <FolderKanban className="w-3.5 h-3.5" />
              <span>Organizar</span>
            </button>
          )}
        </header>

        {/* Scrollable Workspace */}
        <main className="flex-1 flex flex-col min-w-0 overflow-y-auto bg-[#F7F7F5] dark:bg-[#0B0C0E]">
          <Suspense fallback={<PageLoadingFallback />}>
            {currentTab === 'dashboard' && (
              <Dashboard
                totalNotesLifetime={totalLifetime}
                processedNotesLifetime={processedLifetime}
                pendingNotesCount={pendingLifetime}
                clientsCount={clientsCount}
                recentHistory={recentHistory}
                onNavigateTab={setCurrentTab}
                onViewInvoiceDetails={(item) => setSelectedDetailRecord(item)}
                onLoadSamples={() => setCurrentTab('process')}
                onDataChanged={refreshGlobalState}
              />
            )}

            {currentTab === 'monthly' && (
              <MonthlyOverviewPage
                history={recentHistory}
                onViewInvoiceDetails={(item) => setSelectedDetailRecord(item)}
                onNavigateTab={setCurrentTab}
              />
            )}

            {currentTab === 'taxes' && (
              <TaxEstimationPage
                history={recentHistory}
                onViewInvoiceDetails={(item) => setSelectedDetailRecord(item)}
                onNavigateTab={setCurrentTab}
              />
            )}

            {currentTab === 'process' && (
              <ProcessInvoices
                onProcessingCompleted={refreshGlobalState}
              />
            )}

            {currentTab === 'upload' && (
              <UploadDataPage
                onDataUploaded={refreshGlobalState}
                onNavigateTab={setCurrentTab}
              />
            )}

            {currentTab === 'clients' && (
              <ClientsPage onDataChanged={refreshGlobalState} />
            )}

            {currentTab === 'history' && (
              <HistoryPage
                onViewInvoiceDetails={(item) => setSelectedDetailRecord(item)}
                onOpenResetModal={() => setIsResetModalOpen(true)}
                onDataChanged={refreshGlobalState}
              />
            )}

            {currentTab === 'settings' && (
              <SettingsPage
                onSettingsSaved={refreshGlobalState}
                onOpenResetModal={() => setIsResetModalOpen(true)}
              />
            )}
          </Suspense>
        </main>
      </div>

      {/* Detail Inspector Modal */}
      {selectedDetailRecord && (
        <Suspense fallback={null}>
          <InvoiceDetailModal
            item={selectedDetailRecord}
            onClose={() => setSelectedDetailRecord(null)}
          />
        </Suspense>
      )}

      {/* Reset Modal Global */}
      {isResetModalOpen && (
        <Suspense fallback={null}>
          <ResetModal
            isOpen={isResetModalOpen}
            onClose={() => setIsResetModalOpen(false)}
            onResetComplete={() => {
              refreshGlobalState();
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
