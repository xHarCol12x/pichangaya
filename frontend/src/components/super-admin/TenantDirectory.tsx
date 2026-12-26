"use client";

import { Search, Loader2, Download, Plus } from "lucide-react";
import { TenantRow } from "@/components/super-admin/TenantRow";
import type { Tenant } from "@/components/super-admin/types";

interface TenantDirectoryProps {
    tenants: Tenant[];
    loading: boolean;
    searchTerm: string;
    setSearchTerm: (value: string) => void;
    filterPlan: string;
    setFilterPlan: (value: string) => void;
    filterStatus: string;
    setFilterStatus: (value: string) => void;
    onExport: () => void;
    onCreate: () => void;
    onPermissions: (tenant: Tenant) => void;
    onImpersonate: (tenant: Tenant) => void;
    onDetail: (tenant: Tenant) => void;
    onEdit: (tenant: Tenant) => void;
    onToggleStatus: (tenant: Tenant) => void;
}

export function TenantDirectory({
    tenants,
    loading,
    searchTerm,
    setSearchTerm,
    filterPlan,
    setFilterPlan,
    filterStatus,
    setFilterStatus,
    onExport,
    onCreate,
    onPermissions,
    onImpersonate,
    onDetail,
    onEdit,
    onToggleStatus,
}: TenantDirectoryProps) {
    return (
        <div className="glass rounded-3xl border border-slate-200 dark:border-white/5 overflow-hidden flex flex-col">
            <div className="p-4 sm:p-6 border-b border-slate-200 dark:border-white/5 flex flex-col xl:flex-row gap-4 justify-between items-start xl:items-center bg-slate-100 dark:bg-white/5">
                <div className="flex items-center gap-3">
                    <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Directorio de Clientes</h2>
                    <span className="bg-slate-200 dark:bg-white/10 text-slate-900 dark:text-white text-xs font-bold px-2.5 py-1 rounded-full">{tenants.length}</span>
                </div>

                <div className="flex flex-wrap gap-3 w-full xl:w-auto items-center">
                    <div className="relative flex-1 min-w-[200px]">
                        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 dark:text-slate-400" />
                        <input
                            type="text"
                            placeholder="Buscar cliente..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full bg-slate-100/50 dark:bg-slate-900/50 border border-slate-200 dark:border-white/10 rounded-xl py-2 pl-9 pr-4 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-accent"
                        />
                    </div>
                    <select
                        value={filterPlan}
                        onChange={(e) => setFilterPlan(e.target.value)}
                        className="bg-slate-100/50 dark:bg-slate-900/50 border border-slate-200 dark:border-white/10 rounded-xl py-2 px-4 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-accent"
                    >
                        <option value="ALL">Todo Plan</option>
                        <option value="FREE_TRIAL">Prueba</option>
                        <option value="BASIC">Básico</option>
                        <option value="PRO">Pro</option>
                    </select>
                    <select
                        value={filterStatus}
                        onChange={(e) => setFilterStatus(e.target.value)}
                        className="bg-slate-100/50 dark:bg-slate-900/50 border border-slate-200 dark:border-white/10 rounded-xl py-2 px-4 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-accent"
                    >
                        <option value="ALL">Todo Estado</option>
                        <option value="ACTIVE">Activos</option>
                        <option value="SUSPENDED">Suspendidos</option>
                    </select>
                    <div className="flex items-center gap-2 ml-auto sm:ml-0">
                        <button
                            onClick={onExport}
                            className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/10 rounded-xl py-2 px-3 text-sm focus:outline-none transition-colors flex items-center gap-2 h-[38px]"
                            title="Exportar directorio visible a CSV"
                        >
                            <Download className="w-4 h-4" />
                            <span className="hidden sm:inline">Exportar</span>
                        </button>
                        <button
                            onClick={onCreate}
                            className="bg-accent hover:bg-accent/90 text-slate-950 font-bold rounded-xl py-2 px-4 focus:outline-none transition-colors flex items-center gap-2 h-[38px] shadow-[0_0_15px_rgba(56,189,248,0.2)]"
                        >
                            <Plus className="w-4 h-4" />
                            Nuevo Cliente
                        </button>
                    </div>
                </div>
            </div>

            <div className="overflow-x-auto w-full">
                <table className="w-full text-left border-collapse min-w-[800px]">
                    <thead>
                        <tr className="border-b border-slate-200 dark:border-white/10 text-slate-400 dark:text-slate-500 dark:text-slate-400 text-xs uppercase tracking-wider bg-slate-100 dark:bg-slate-900/20">
                            <th className="p-4 font-medium pl-6">Cliente</th>
                            <th className="p-4 font-medium">Plan</th>
                            <th className="p-4 font-medium">Estado</th>
                            <th className="p-4 font-medium">Vencimiento</th>
                            <th className="p-4 font-medium pr-6 text-right">Acciones</th>
                        </tr>
                    </thead>
                    <tbody className="text-sm">
                        {loading ? (
                            <tr><td colSpan={5} className="p-8 text-center text-slate-400 dark:text-slate-500"><Loader2 className="w-6 h-6 animate-spin mx-auto mb-2" />Cargando clientes...</td></tr>
                        ) : tenants.length === 0 ? (
                            <tr><td colSpan={5} className="p-8 text-center text-slate-400 dark:text-slate-500">No se encontraron clientes que coincidan con los filtros.</td></tr>
                        ) : (
                            tenants.map((tenant) => (
                                <TenantRow
                                    key={tenant.id}
                                    tenant={tenant}
                                    onPermissions={() => onPermissions(tenant)}
                                    onImpersonate={() => onImpersonate(tenant)}
                                    onDetail={() => onDetail(tenant)}
                                    onEdit={() => onEdit(tenant)}
                                    onToggleStatus={() => onToggleStatus(tenant)}
                                />
                            ))
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
