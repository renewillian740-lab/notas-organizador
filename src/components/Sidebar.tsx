import React from 'react';
import {
  LayoutDashboard,
  CalendarDays,
  FolderKanban,
  FolderUp,
  Users,
  History,
  Settings,
  ShieldCheck,
  Sun,
  Moon,
  Monitor,
  Trash2,
  Calculator,
  X,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

export type AppTabId =
  | 'dashboard'
  | 'monthly'
  | 'taxes'
  | 'process'
  | 'upload'
  | 'clients'
  | 'history'
  | 'settings';

interface SidebarProps {
  currentTab: AppTabId;
  onSelectTab: (tab: AppTabId) => void;
  onOpenResetModal?: () => void;
  pendingReviewCount: number;
  clientsCount: number;
  historyCount: number;
  isOpen?: boolean;
  onClose?: () => void;
}

interface NavGroup {
  title: string;
  items: Array<{
    id: AppTabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: { text: string; variant: 'neutral' | 'amber' } | null;
  }>;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onSelectTab,
  onOpenResetModal,
  pendingReviewCount,
  clientsCount,
  historyCount,
  isOpen = false,
  onClose,
}) => {
  const { theme, setTheme } = useTheme();

  const navGroups: NavGroup[] = [
    {
      title: 'Visão Geral',
      items: [
        { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { id: 'monthly', label: 'Visão Mensal', icon: CalendarDays },
        { id: 'taxes', label: 'Impostos (DAS)', icon: Calculator },
      ],
    },
    {
      title: 'Notas Fiscais',
      items: [
        {
          id: 'process',
          label: 'Importar Nota Fiscal',
          icon: FolderKanban,
          badge: pendingReviewCount > 0 ? { text: `${pendingReviewCount}`, variant: 'amber' } : null,
        },
        { id: 'upload', label: 'Subir Dados', icon: FolderUp },
        {
          id: 'history',
          label: 'Histórico',
          icon: History,
          badge: historyCount > 0 ? { text: `${historyCount}`, variant: 'neutral' } : null,
        },
        {
          id: 'clients',
          label: 'Clientes',
          icon: Users,
          badge: clientsCount > 0 ? { text: `${clientsCount}`, variant: 'neutral' } : null,
        },
      ],
    },
    {
      title: 'Sistema',
      items: [{ id: 'settings', label: 'Configurações', icon: Settings }],
    },
  ];

  const handleSelect = (tab: AppTabId) => {
    onSelectTab(tab);
    if (onClose) onClose();
  };

  const renderSidebarBody = (idPrefix: string) => (
    <aside className="w-60 h-full bg-[#F1F1EE] dark:bg-[#111317] text-zinc-700 dark:text-zinc-300 flex flex-col shrink-0 border-r border-[#E5E5E0] dark:border-[#262930] select-none">
      {/* Brand Header */}
      <div className="px-4 py-4 border-b border-[#E5E5E0] dark:border-[#262930] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 flex items-center justify-center shrink-0">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="w-4 h-4"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M4 6a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6z" />
              <path d="M9 13h6" />
              <path d="M9 16h4" />
            </svg>
          </div>
          <div className="min-w-0">
            <h1 className="font-semibold text-[13px] tracking-tight text-zinc-900 dark:text-zinc-100 leading-tight truncate">
              Organizador NF
            </h1>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-tight">
              Gestão Fiscal
            </p>
          </div>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar menu"
            className="lg:hidden p-1.5 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 px-2.5 py-3.5 space-y-5 overflow-y-auto">
        {navGroups.map((group) => (
          <div key={group.title} className="space-y-1">
            <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-400 dark:text-zinc-500">
              {group.title}
            </div>
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = currentTab === item.id;

              return (
                <button
                  key={item.id}
                  id={`${idPrefix}nav-btn-${item.id}`}
                  onClick={() => handleSelect(item.id)}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[13px] transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 font-medium shadow-[0_1px_2px_rgba(0,0,0,0.08)]'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 hover:bg-zinc-200/60 dark:hover:bg-zinc-800/70 font-normal'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive
                          ? 'text-white dark:text-zinc-950'
                          : 'text-zinc-500 dark:text-zinc-400'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </div>

                  {item.badge && (
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-md font-medium tabular-nums shrink-0 ${
                        isActive
                          ? 'bg-white/15 text-white dark:bg-zinc-900/15 dark:text-zinc-900'
                          : item.badge.variant === 'amber'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-200 dark:border-amber-800/70'
                          : 'bg-zinc-200/80 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                      }`}
                    >
                      {item.badge.text}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Footer Controls */}
      <div className="p-2.5 border-t border-[#E5E5E0] dark:border-[#262930] space-y-2">
        {/* Theme Switcher */}
        <div className="p-0.5 rounded-lg bg-[#E7E7E2] dark:bg-[#191C22] border border-[#DFDFD9] dark:border-[#262930] flex items-center gap-0.5">
          <button
            type="button"
            id={`${idPrefix}theme-btn-light`}
            onClick={() => setTheme('light')}
            title="Tema Claro"
            className={`flex-1 flex items-center justify-center gap-1 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
              theme === 'light'
                ? 'bg-white text-zinc-900 shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
            }`}
          >
            <Sun className="w-3 h-3" />
            <span>Claro</span>
          </button>
          <button
            type="button"
            id={`${idPrefix}theme-btn-dark`}
            onClick={() => setTheme('dark')}
            title="Tema Escuro"
            className={`flex-1 flex items-center justify-center gap-1 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
              theme === 'dark'
                ? 'bg-zinc-800 text-white shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
            }`}
          >
            <Moon className="w-3 h-3" />
            <span>Escuro</span>
          </button>
          <button
            type="button"
            id={`${idPrefix}theme-btn-system`}
            onClick={() => setTheme('system')}
            title="Seguir Sistema Operacional"
            className={`px-2 py-1 rounded-md text-[11px] transition-colors cursor-pointer ${
              theme === 'system'
                ? 'bg-white text-zinc-900 dark:bg-zinc-800 dark:text-white shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
            }`}
          >
            <Monitor className="w-3 h-3" />
          </button>
        </div>

        {/* Local Integrity Info */}
        <div className="px-2.5 py-2 rounded-lg bg-[#E9E9E4]/70 dark:bg-[#16181D] border border-[#E0E0DA] dark:border-[#262930] text-[11px] text-zinc-600 dark:text-zinc-400 flex items-center gap-2">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
          <span className="leading-tight">Originais preservados</span>
        </div>

        {/* Reset */}
        {onOpenResetModal && (
          <button
            type="button"
            id={`${idPrefix}sidebar-btn-reset-all`}
            onClick={() => {
              if (onClose) onClose();
              onOpenResetModal();
            }}
            className="w-full flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-rose-700 dark:hover:text-rose-400 hover:bg-rose-50/80 dark:hover:bg-rose-950/30 text-xs font-medium transition-colors cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            <span>Zerar dados</span>
          </button>
        )}
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <div className="hidden lg:flex h-full shrink-0">{renderSidebarBody('')}</div>

      {/* Mobile / Tablet drawer */}
      {isOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-zinc-950/50 backdrop-blur-[1px]"
            onClick={onClose}
          />
          <div className="relative z-10 h-full">{renderSidebarBody('mobile-')}</div>
        </div>
      )}
    </>
  );
};
