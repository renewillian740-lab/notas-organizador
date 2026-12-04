import React, { useState, useEffect } from 'react';
import {
  Save,
  Download,
  Upload,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Sun,
  Moon,
  Monitor,
  Trash2,
} from 'lucide-react';
import { AppSettings } from '../types';
import { db, DEFAULT_SETTINGS } from '../services/db';
import { useTheme, ThemeMode } from '../context/ThemeContext';
import { ResetModal } from './ResetModal';
import { triggerBlobDownload } from '../services/fileOrganizer';

interface SettingsPageProps {
  onSettingsSaved: () => void;
  onOpenResetModal?: () => void;
}

const NAMING_PATTERN_OPTIONS = [
  {
    id: 'NF_[NUMERO]_[CLIENTE]_[VALOR]_[DATA].pdf',
    label: 'Padrão Oficial',
    preview: 'NF_39_ACME_LOGISTICA_R$1500,00_18-09-2026.pdf',
  },
  {
    id: '[DATA]_[CLIENTE]_NF_[NUMERO]_[VALOR].pdf',
    label: 'Cronológico (Data primeiro)',
    preview: '18-09-2026_ACME_LOGISTICA_NF_39_R$1500,00.pdf',
  },
  {
    id: '[CLIENTE]_NF_[NUMERO]_[DATA].pdf',
    label: 'Por Cliente (sem valor no nome)',
    preview: 'ACME_LOGISTICA_NF_39_18-09-2026.pdf',
  },
  {
    id: 'NF_[NUMERO]_[CLIENTE].pdf',
    label: 'Compacto',
    preview: 'NF_39_ACME_LOGISTICA.pdf',
  },
];

export const SettingsPage: React.FC<SettingsPageProps> = ({
  onSettingsSaved,
  onOpenResetModal,
}) => {
  const { theme, setTheme } = useTheme();
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [importMessage, setImportMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);

  useEffect(() => {
    setSettings(db.getSettings());
  }, []);

  const handleThemeChange = (newTheme: ThemeMode) => {
    setTheme(newTheme);
    setSettings((prev) => ({ ...prev, theme: newTheme }));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    db.saveSettings(settings);
    setSaveSuccess(true);
    onSettingsSaved();
    setTimeout(() => setSaveSuccess(false), 3000);
  };

  const handleReset = () => {
    if (window.confirm('Deseja restaurar todas as configurações para o padrão original?')) {
      setSettings(DEFAULT_SETTINGS);
      db.saveSettings(DEFAULT_SETTINGS);
      setTheme(DEFAULT_SETTINGS.theme || 'light');
      onSettingsSaved();
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    }
  };

  const handleExportBackup = () => {
    const jsonStr = db.exportBackup();
    const blob = new Blob([jsonStr], { type: 'application/json' });
    triggerBlobDownload(
      blob,
      `backup_organizador_nf_${new Date().toISOString().slice(0, 10)}.json`
    );
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      const success = db.importBackup(content);
      if (success) {
        const updated = db.getSettings();
        setSettings(updated);
        if (updated.theme) setTheme(updated.theme);
        setImportMessage({ type: 'success', text: 'Backup restaurado com sucesso!' });
        onSettingsSaved();
      } else {
        setImportMessage({
          type: 'error',
          text: 'Arquivo de backup inválido. Verifique o formato JSON.',
        });
      }
      setTimeout(() => setImportMessage(null), 4000);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const folderStructureOptions = [
    {
      id: 'MES_CLIENTE',
      title: 'Mês / Cliente',
      pathExample: '09_-_SETEMBRO / ACME_LOGISTICA / NF_...pdf',
    },
    {
      id: 'ANO_MES_CLIENTE',
      title: 'Ano / Mês / Cliente',
      pathExample: '2026 / 09_-_SETEMBRO / ACME_LOGISTICA / NF_...pdf',
    },
    {
      id: 'CLIENTE_MES',
      title: 'Cliente / Mês',
      pathExample: 'ACME_LOGISTICA / 09_-_SETEMBRO / NF_...pdf',
    },
    {
      id: 'CLIENTE_DIRETO',
      title: 'Apenas Cliente',
      pathExample: 'ACME_LOGISTICA / NF_...pdf',
    },
  ];

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto space-y-5 text-zinc-900 dark:text-zinc-100">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Configurações</h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Personalize estrutura de pastas, nomenclatura dos PDFs, dados do emissor e alíquota de imposto.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restaurar padrões</span>
          </button>

          <button
            id="btn-save-settings-top"
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-950 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Salvar alterações</span>
          </button>
        </div>
      </div>

      {saveSuccess && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-300">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="font-medium">Configurações salvas e aplicadas com sucesso.</span>
        </div>
      )}

      {importMessage && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
            importMessage.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/70 text-emerald-800 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/70 text-rose-800 dark:text-rose-200'
          }`}
        >
          {importMessage.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{importMessage.text}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-4">
        {/* Aparência */}
        <section className="p-5 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] space-y-3">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Aparência
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">Tema da interface</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {[
              { id: 'light' as ThemeMode, label: 'Claro', Icon: Sun },
              { id: 'dark' as ThemeMode, label: 'Escuro', Icon: Moon },
              { id: 'system' as ThemeMode, label: 'Automático', Icon: Monitor },
            ].map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                id={`theme-select-${id}`}
                onClick={() => handleThemeChange(id)}
                className={`p-3 rounded-lg border text-left transition-colors cursor-pointer flex items-center justify-between ${
                  theme === id
                    ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-100/70 dark:bg-zinc-800/70'
                    : 'border-[#E6E6E1] dark:border-[#262930] hover:bg-zinc-50 dark:hover:bg-zinc-800/40'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Icon className="w-4 h-4 text-zinc-600 dark:text-zinc-300" />
                  <span className="text-xs font-medium">{label}</span>
                </div>
                {theme === id && (
                  <span className="w-2 h-2 rounded-full bg-zinc-900 dark:bg-zinc-100" />
                )}
              </button>
            ))}
          </div>
        </section>

        {/* Minha Empresa & Parâmetros Fiscais */}
        <section className="p-5 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] space-y-3.5">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Minha Empresa &amp; Parâmetros Fiscais
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Dados do prestador para distinguir automaticamente do cliente tomador e calcular o DAS
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                CNPJ da Minha Empresa
              </label>
              <input
                id="input-issuer-cnpj"
                type="text"
                value={settings.issuerCnpj || ''}
                onChange={(e) => setSettings({ ...settings, issuerCnpj: e.target.value })}
                placeholder="47.042.028/0001-55"
                className="w-full px-3 py-1.5 rounded-lg border border-[#E6E6E1] dark:border-[#262930] bg-[#F7F7F5] dark:bg-[#111317] text-xs font-mono focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Razão Social / Nome da Empresa
              </label>
              <input
                id="input-issuer-name"
                type="text"
                value={settings.issuerName || ''}
                onChange={(e) => setSettings({ ...settings, issuerName: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg border border-[#E6E6E1] dark:border-[#262930] bg-[#F7F7F5] dark:bg-[#111317] text-xs uppercase font-medium focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Alíquota Padrão de Imposto (%)
              </label>
              <div className="relative w-32">
                <input
                  id="input-default-tax-rate"
                  type="number"
                  step="0.1"
                  min="0"
                  max="100"
                  value={settings.defaultTaxRate !== undefined ? settings.defaultTaxRate : 6.0}
                  onChange={(e) =>
                    setSettings({ ...settings, defaultTaxRate: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full pl-3 pr-7 py-1.5 rounded-lg border border-[#E6E6E1] dark:border-[#262930] bg-[#F7F7F5] dark:bg-[#111317] text-xs font-semibold tabular-nums text-right focus:outline-hidden"
                />
                <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-zinc-400">
                  %
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Limite de Alerta RBT12 / Meta Anual (R$)
              </label>
              <input
                id="input-annual-revenue-goal"
                type="number"
                step="1000"
                min="10000"
                value={settings.annualRevenueGoal ?? 180000}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    annualRevenueGoal: parseFloat(e.target.value) || 180000,
                  })
                }
                className="w-full max-w-xs px-3 py-1.5 rounded-lg border border-[#E6E6E1] dark:border-[#262930] bg-[#F7F7F5] dark:bg-[#111317] text-xs font-semibold tabular-nums focus:outline-hidden"
              />
            </div>
          </div>
        </section>

        {/* Estrutura de Subpastas */}
        <section className="p-5 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] space-y-3">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Estrutura de Subpastas no Mac
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Hierarquia criada dentro da pasta selecionada
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {folderStructureOptions.map((opt) => {
              const isSelected = settings.folderStructure === opt.id;
              return (
                <label
                  key={opt.id}
                  className={`p-3 rounded-lg border cursor-pointer text-xs transition-colors flex flex-col gap-1.5 ${
                    isSelected
                      ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-100/70 dark:bg-zinc-800/70'
                      : 'border-[#E6E6E1] dark:border-[#262930] hover:bg-zinc-50 dark:hover:bg-zinc-800/40'
                  }`}
                >
                  <input
                    type="radio"
                    name="folderStructure"
                    value={opt.id}
                    checked={isSelected}
                    onChange={() => setSettings({ ...settings, folderStructure: opt.id as any })}
                    className="sr-only"
                  />
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{opt.title}</span>
                    {isSelected && (
                      <span className="w-1.5 h-1.5 rounded-full bg-zinc-900 dark:bg-zinc-100" />
                    )}
                  </div>
                  <div className="font-mono text-[11px] text-zinc-500 truncate">
                    {opt.pathExample}
                  </div>
                </label>
              );
            })}
          </div>
        </section>

        {/* Padrão de Nomenclatura */}
        <section className="p-5 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] space-y-3">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Padrão de Nome dos Arquivos
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Escolha como cada nota fiscal será renomeada
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {NAMING_PATTERN_OPTIONS.map((opt) => {
              const isSelected = settings.namingPattern === opt.id;
              return (
                <label
                  key={opt.id}
                  className={`p-3 rounded-lg border cursor-pointer text-xs transition-colors flex flex-col gap-1.5 ${
                    isSelected
                      ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-100/70 dark:bg-zinc-800/70'
                      : 'border-[#E6E6E1] dark:border-[#262930] hover:bg-zinc-50 dark:hover:bg-zinc-800/40'
                  }`}
                >
                  <input
                    type="radio"
                    name="namingPattern"
                    value={opt.id}
                    checked={isSelected}
                    onChange={() => setSettings({ ...settings, namingPattern: opt.id })}
                    className="sr-only"
                  />
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{opt.label}</span>
                    <span className="font-mono text-[10px] text-zinc-500">{opt.id}</span>
                  </div>
                  <div className="font-mono text-[11px] text-zinc-500 truncate">
                    {opt.preview}
                  </div>
                </label>
              );
            })}
          </div>
        </section>

        {/* Regras de Identificação */}
        <section className="p-5 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] space-y-2.5 text-xs">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Regras de Identificação
          </h2>
          <label className="flex items-start gap-2.5 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={settings.autoRegisterNewClients}
              onChange={(e) =>
                setSettings({ ...settings, autoRegisterNewClients: e.target.checked })
              }
              className="mt-0.5 rounded border-zinc-300 cursor-pointer"
            />
            <span>Cadastrar automaticamente novas empresas identificadas no documento</span>
          </label>
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.alertOnAmbiguity}
              onChange={(e) => setSettings({ ...settings, alertOnAmbiguity: e.target.checked })}
              className="mt-0.5 rounded border-zinc-300 cursor-pointer"
            />
            <span>Solicitar confirmação manual em notas com múltiplos CNPJs ou ambiguidade</span>
          </label>
        </section>

        {/* Backup & Restauração */}
        <section className="p-5 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] space-y-3">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Backup e Restauração
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Exporte ou restaure histórico, clientes, DAS e configurações em JSON
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              id="btn-export-full-backup"
              type="button"
              onClick={handleExportBackup}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Baixar backup (.json)</span>
            </button>

            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>Restaurar arquivo</span>
              <input type="file" accept=".json" onChange={handleImportBackup} className="sr-only" />
            </label>
          </div>
        </section>

        {/* Zerar Dados */}
        <section className="p-5 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Zerar Dados do Sistema
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Limpa histórico, clientes e PDFs em cache no navegador
            </p>
          </div>

          <button
            id="btn-settings-open-reset-all"
            type="button"
            onClick={() => (onOpenResetModal ? onOpenResetModal() : setIsResetModalOpen(true))}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 cursor-pointer shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Zerar tudo</span>
          </button>
        </section>

        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={handleReset}
            className="text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
          >
            Restaurar valores padrão
          </button>

          <button
            id="btn-save-settings"
            type="submit"
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-950 cursor-pointer"
          >
            Salvar configurações
          </button>
        </div>
      </form>

      <ResetModal
        isOpen={isResetModalOpen}
        onClose={() => setIsResetModalOpen(false)}
        onResetComplete={() => onSettingsSaved()}
      />
    </div>
  );
};
