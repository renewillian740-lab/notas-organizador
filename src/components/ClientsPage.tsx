import React, { useState, useEffect, useMemo } from 'react';
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  Building2,
  X,
  AlertCircle,
} from 'lucide-react';
import { Client, HistoryRecord } from '../types';
import { db } from '../services/db';
import { cleanCNPJ, isValidCNPJ } from '../utils/cnpjValidator';
import { formatBRL } from '../utils/monthUtils';

interface ClientsPageProps {
  onDataChanged?: () => void;
}

export const ClientsPage: React.FC<ClientsPageProps> = ({ onDataChanged }) => {
  const [clients, setClients] = useState<Client[]>([]);
  const [history, setHistory] = useState<HistoryRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);

  // Form states
  const [cnpjInput, setCnpjInput] = useState('');
  const [customNameInput, setCustomNameInput] = useState('');
  const [razaoSocialInput, setRazaoSocialInput] = useState('');
  const [nomeFantasiaInput, setNomeFantasiaInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const loadClients = () => {
    setClients(db.getClients());
    setHistory(db.getHistory());
  };

  useEffect(() => {
    loadClients();
  }, []);

  const getClientStats = (client: Client) => {
    const clientHistory = history.filter(
      (h) =>
        (client.cleanCnpj && h.cleanCnpj === client.cleanCnpj) ||
        h.clientName.toUpperCase() === client.customName.toUpperCase()
    );
    const historySum = clientHistory.reduce((acc, h) => acc + (h.invoiceValue || 0), 0);
    return {
      notesCount: Math.max(client.notesCount || 0, clientHistory.length),
      totalValue: Math.max(client.notesTotalValue || 0, historySum),
    };
  };

  const grandTotalClientsValue = useMemo(
    () => clients.reduce((acc, c) => acc + getClientStats(c).totalValue, 0),
    [clients, history]
  );

  const openAddModal = () => {
    setEditingClient(null);
    setCnpjInput('');
    setCustomNameInput('');
    setRazaoSocialInput('');
    setNomeFantasiaInput('');
    setEmailInput('');
    setPhoneInput('');
    setErrorMessage('');
    setIsModalOpen(true);
  };

  const openEditModal = (client: Client) => {
    setEditingClient(client);
    setCnpjInput(client.cnpj);
    setCustomNameInput(client.customName);
    setRazaoSocialInput(client.razaoSocial || '');
    setNomeFantasiaInput(client.nomeFantasia || '');
    setEmailInput(client.email || '');
    setPhoneInput(client.phone || '');
    setErrorMessage('');
    setIsModalOpen(true);
  };

  const handleSaveClient = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    const clean = cleanCNPJ(cnpjInput);
    if (!clean) {
      setErrorMessage('Por favor, informe o CNPJ.');
      return;
    }

    if (!isValidCNPJ(clean)) {
      setErrorMessage('CNPJ inválido de acordo com as regras da Receita Federal.');
      return;
    }

    if (!customNameInput.trim()) {
      setErrorMessage('O nome do cliente é obrigatório.');
      return;
    }

    db.addOrUpdateClient({
      cnpj: clean,
      customName: customNameInput.trim(),
      razaoSocial: razaoSocialInput.trim() || undefined,
      nomeFantasia: nomeFantasiaInput.trim() || undefined,
      email: emailInput.trim() || undefined,
      phone: phoneInput.trim() || undefined,
    });

    loadClients();
    onDataChanged?.();
    setIsModalOpen(false);
  };

  const handleDeleteClient = (client: Client) => {
    if (
      window.confirm(
        `Tem certeza que deseja remover o cliente "${client.customName}" (${client.cnpj})?`
      )
    ) {
      db.deleteClient(client.id);
      loadClients();
      onDataChanged?.();
    }
  };

  const filteredClients = clients.filter((c) => {
    const query = searchQuery.toLowerCase();
    return (
      c.customName.toLowerCase().includes(query) ||
      c.cleanCnpj.includes(cleanCNPJ(query)) ||
      (c.razaoSocial && c.razaoSocial.toLowerCase().includes(query)) ||
      (c.nomeFantasia && c.nomeFantasia.toLowerCase().includes(query))
    );
  });

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-5 text-zinc-900 dark:text-zinc-100">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Clientes
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Tomadores cadastrados e associação por CNPJ para nomeação automática de pastas.
          </p>
        </div>

        <button
          id="btn-add-client-top"
          onClick={openAddModal}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-950 transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Novo cliente</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="p-4 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] space-y-1">
          <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Clientes cadastrados
          </span>
          <div className="text-2xl font-semibold tracking-tight tabular-nums">
            {clients.length}
          </div>
          <span className="text-[11px] text-zinc-500 block">Tomadores registrados</span>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] space-y-1">
          <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Notas vinculadas
          </span>
          <div className="text-2xl font-semibold tracking-tight tabular-nums">
            {clients.reduce((acc, c) => acc + getClientStats(c).notesCount, 0)}
          </div>
          <span className="text-[11px] text-zinc-500 block">Documentos associados</span>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] space-y-1">
          <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Faturamento acumulado
          </span>
          <div className="text-2xl font-semibold tracking-tight text-emerald-700 dark:text-emerald-400 tabular-nums">
            {formatBRL(grandTotalClientsValue)}
          </div>
          <span className="text-[11px] text-zinc-500 block">Total por tomadores</span>
        </div>
      </div>

      {/* Search */}
      <div className="p-3 rounded-xl bg-white dark:bg-[#16181D] border border-[#E6E6E1] dark:border-[#262930] flex items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            id="input-search-clients"
            type="text"
            placeholder="Pesquisar por nome do cliente, razão social ou CNPJ..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-8 pr-3 py-1 text-xs bg-transparent border-0 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-hidden"
          />
        </div>
        <div className="text-xs text-zinc-500 px-2 shrink-0 tabular-nums">
          {filteredClients.length} {filteredClients.length === 1 ? 'cliente' : 'clientes'}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-[#16181D] rounded-xl border border-[#E6E6E1] dark:border-[#262930] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF9F7] dark:bg-[#1B1E24] border-b border-[#E6E6E1] dark:border-[#262930] text-zinc-500 dark:text-zinc-400 font-medium uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-2.5 px-3">Cliente</th>
                <th className="py-2.5 px-3">CNPJ</th>
                <th className="py-2.5 px-3 hidden xl:table-cell">Razão Social</th>
                <th className="py-2.5 px-3 text-center">Notas</th>
                <th className="py-2.5 px-3 text-right">Part.</th>
                <th className="py-2.5 px-3 text-right">Faturamento</th>
                <th className="py-2.5 px-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEFEA] dark:divide-[#23262E]">
              {filteredClients.length > 0 ? (
                filteredClients.map((client) => {
                  const stats = getClientStats(client);
                  const share =
                    grandTotalClientsValue > 0
                      ? Math.round((stats.totalValue / grandTotalClientsValue) * 100)
                      : 0;
                  const initial = client.customName.charAt(0).toUpperCase() || 'C';

                  return (
                    <tr key={client.id} className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/35 transition-colors">
                      <td className="py-2.5 px-3 max-w-[220px]">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 font-semibold text-xs flex items-center justify-center shrink-0">
                            {initial}
                          </div>
                          <div className="min-w-0">
                            <span className="font-semibold text-zinc-900 dark:text-zinc-100 block truncate">
                              {client.customName}
                            </span>
                            {client.nomeFantasia && client.nomeFantasia !== client.customName && (
                              <span className="text-[11px] text-zinc-500 block truncate">
                                {client.nomeFantasia}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-zinc-600 dark:text-zinc-400 text-[11px] whitespace-nowrap">
                        {client.cnpj}
                      </td>
                      <td className="py-2.5 px-3 text-zinc-600 dark:text-zinc-400 max-w-[180px] truncate hidden xl:table-cell">
                        {client.razaoSocial || '-'}
                      </td>
                      <td className="py-2.5 px-3 text-center tabular-nums">
                        <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                          {stats.notesCount}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right text-zinc-500 tabular-nums whitespace-nowrap">
                        {share}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                        {formatBRL(stats.totalValue)}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            id={`btn-edit-client-${client.cleanCnpj}`}
                            onClick={() => openEditModal(client)}
                            title="Editar"
                            className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            id={`btn-delete-client-${client.cleanCnpj}`}
                            onClick={() => handleDeleteClient(client)}
                            title="Excluir"
                            className="p-1.5 rounded-md text-zinc-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-zinc-500">
                    <Building2 className="w-6 h-6 mx-auto mb-2 opacity-30" />
                    <p className="font-medium text-xs">
                      {searchQuery
                        ? 'Nenhum cliente encontrado com este termo.'
                        : 'Nenhum cliente cadastrado ainda.'}
                    </p>
                    <p className="text-[11px] mt-0.5">
                      Os clientes são registrados automaticamente ao processar notas fiscais.
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Add/Edit Client */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-zinc-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#16181D] rounded-xl shadow-2xl border border-[#E6E6E1] dark:border-[#262930] w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E6E6E1] dark:border-[#262930] flex items-center justify-between bg-[#FAF9F7] dark:bg-[#111317]">
              <h2 className="text-sm font-semibold">
                {editingClient ? 'Editar Cliente' : 'Novo Cliente'}
              </h2>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveClient} className="p-5 space-y-3.5 text-xs">
              {errorMessage && (
                <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300 flex items-center gap-2">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <div>
                <label className="font-medium text-zinc-700 dark:text-zinc-300 block mb-1">
                  CNPJ *
                </label>
                <input
                  id="input-modal-client-cnpj"
                  type="text"
                  value={cnpjInput}
                  onChange={(e) => setCnpjInput(e.target.value)}
                  placeholder="00.000.000/0000-00"
                  className="w-full px-3 py-1.5 rounded-lg border border-[#E6E6E1] dark:border-[#262930] bg-[#F7F7F5] dark:bg-[#111317] font-mono focus:outline-hidden"
                />
              </div>

              <div>
                <label className="font-medium text-zinc-700 dark:text-zinc-300 block mb-1">
                  Nome do Cliente (para pastas e arquivos) *
                </label>
                <input
                  id="input-modal-client-name"
                  type="text"
                  value={customNameInput}
                  onChange={(e) => setCustomNameInput(e.target.value)}
                  placeholder="Ex: ACME LOGISTICA"
                  className="w-full px-3 py-1.5 rounded-lg border border-[#E6E6E1] dark:border-[#262930] bg-[#F7F7F5] dark:bg-[#111317] font-semibold focus:outline-hidden"
                />
              </div>

              <div>
                <label className="font-medium text-zinc-700 dark:text-zinc-300 block mb-1">
                  Razão Social (opcional)
                </label>
                <input
                  id="input-modal-client-razao"
                  type="text"
                  value={razaoSocialInput}
                  onChange={(e) => setRazaoSocialInput(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-[#E6E6E1] dark:border-[#262930] bg-[#F7F7F5] dark:bg-[#111317] focus:outline-hidden"
                />
              </div>

              <div>
                <label className="font-medium text-zinc-700 dark:text-zinc-300 block mb-1">
                  Nome Fantasia (opcional)
                </label>
                <input
                  id="input-modal-client-fantasia"
                  type="text"
                  value={nomeFantasiaInput}
                  onChange={(e) => setNomeFantasiaInput(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-[#E6E6E1] dark:border-[#262930] bg-[#F7F7F5] dark:bg-[#111317] focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-zinc-700 dark:text-zinc-300 block mb-1">
                    E-mail
                  </label>
                  <input
                    id="input-modal-client-email"
                    type="email"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="financeiro@empresa.com"
                    className="w-full px-3 py-1.5 rounded-lg border border-[#E6E6E1] dark:border-[#262930] bg-[#F7F7F5] dark:bg-[#111317] focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="font-medium text-zinc-700 dark:text-zinc-300 block mb-1">
                    Telefone
                  </label>
                  <input
                    id="input-modal-client-phone"
                    type="text"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="(11) 99999-9999"
                    className="w-full px-3 py-1.5 rounded-lg border border-[#E6E6E1] dark:border-[#262930] bg-[#F7F7F5] dark:bg-[#111317] focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-[#E6E6E1] dark:border-[#262930] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3.5 py-1.5 rounded-lg font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  id="btn-save-client-modal"
                  type="submit"
                  className="px-4 py-1.5 rounded-lg font-semibold bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 hover:opacity-90 cursor-pointer"
                >
                  Salvar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
