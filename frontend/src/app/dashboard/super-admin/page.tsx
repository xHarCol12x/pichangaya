"use client";

import React, { useState, useMemo, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
    Users,
    Activity,
    AlertCircle,
    Search,
    Eye,
    Edit2,
    Play,
    Pause,
    DollarSign,
    Loader2,
    Download,
    Plus,
    Key,
    LogIn,
} from "lucide-react";
import api, { audit, clearClientSession, plans as plansApi } from "@/lib/api";
import { queryKeys } from "@/hooks/useQueries";
import { PLAN_LABELS, PLAN_PRICES, type Tenant } from "@/components/super-admin/types";
import { LiveCountdown } from "@/components/super-admin/LiveCountdown";
import { PermissionsModal } from "@/components/super-admin/PermissionsModal";
import { AuditLogsTab } from "@/components/super-admin/AuditLogsTab";
import { TenantDetailModal } from "@/components/super-admin/TenantDetailModal";
import { TenantEditModal } from "@/components/super-admin/TenantEditModal";
import { CreateTenantModal } from "@/components/super-admin/CreateTenantModal";
import { PlansManagementTab } from "@/components/super-admin/PlansManagementTab";

const TENANTS_QUERY_KEY = ["super-admin", "tenants"] as const;

function SuperAdminDashboardContent() {
    const queryClient = useQueryClient();
    const searchParams = useSearchParams();
    const activeTab = (searchParams.get("tab") as "DIRECTORY" | "PLANS" | "AUDIT") || "DIRECTORY";

    const [searchTerm, setSearchTerm] = useState("");
    const [filterPlan, setFilterPlan] = useState("ALL");
    const [filterStatus, setFilterStatus] = useState("ALL");

    const [detailTenant, setDetailTenant] = useState<Tenant | null>(null);
    const [editTenant, setEditTenant] = useState<Tenant | null>(null);
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [managePermissionsTenant, setManagePermissionsTenant] = useState<Tenant | null>(null);

    const { data: tenants = [], isLoading: loading } = useQuery<Tenant[]>({
        queryKey: TENANTS_QUERY_KEY,
        queryFn: async () => {
            const { data } = await api.get("/users/tenants");
            return Array.isArray(data) ? data : [];
        },
        enabled: activeTab === "DIRECTORY",
    });

    const { data: plansData = [], isLoading: plansLoading } = useQuery<any[]>({
        queryKey: queryKeys.plans,
        queryFn: async () => {
            const { data } = await plansApi.getAllAdmin();
            return Array.isArray(data) ? data : [];
        },
        enabled: activeTab === "DIRECTORY" || activeTab === "PLANS",
    });

    const {
        data: auditLogs = [],
        isLoading: auditLoading,
        refetch: refetchAuditLogs,
    } = useQuery<any[]>({
        queryKey: queryKeys.audit(100),
        queryFn: async () => {
            const { data } = await audit.getAll(100);
            return Array.isArray(data) ? data : [];
        },
        enabled: activeTab === "AUDIT",
    });

    const now = new Date();
    const isTenantActive = (t: Tenant) =>
        t.isActive && (!t.subscriptionEndsAt || new Date(t.subscriptionEndsAt) > now);

    const activeTenants = tenants.filter(isTenantActive).length;
    const suspendedTenants = tenants.length - activeTenants;
    const mrr = tenants.filter(isTenantActive).reduce((sum, t) => sum + (PLAN_PRICES[t.plan] || 0), 0);

    const next7Days = new Date();
    next7Days.setDate(next7Days.getDate() + 7);

    const expiringTenants = tenants.filter((t) => {
        if (!t.isActive || !t.subscriptionEndsAt) return false;
        const end = new Date(t.subscriptionEndsAt);
        return end <= next7Days && end > now;
    });

    const expiredActiveTenants = tenants.filter((t) => {
        if (!t.isActive || !t.subscriptionEndsAt) return false;
        return new Date(t.subscriptionEndsAt) <= now;
    });

    const filteredTenants = useMemo(() => {
        const refNow = new Date();
        const checkActive = (t: Tenant) =>
            t.isActive && (!t.subscriptionEndsAt || new Date(t.subscriptionEndsAt) > refNow);

        return tenants
            .filter((t) => {
                const matchesSearch =
                    (t.name?.toLowerCase() || "").includes(searchTerm.toLowerCase()) ||
                    (t.email?.toLowerCase() || "").includes(searchTerm.toLowerCase());
                const matchesPlan = filterPlan === "ALL" || t.plan === filterPlan;
                const matchesStatus =
                    filterStatus === "ALL" ||
                    (filterStatus === "ACTIVE" ? checkActive(t) : !checkActive(t));
                return matchesSearch && matchesPlan && matchesStatus;
            })
            .sort((a, b) => {
                const aActive = checkActive(a);
                const bActive = checkActive(b);
                if (!aActive && bActive) return 1;
                if (aActive && !bActive) return -1;
                return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
            });
    }, [tenants, searchTerm, filterPlan, filterStatus]);

    const updateTenantCache = (updater: (prev: Tenant[]) => Tenant[]) => {
        queryClient.setQueryData<Tenant[]>(TENANTS_QUERY_KEY, (prev) => updater(prev ?? []));
    };

    const toggleTenantStatus = async (tenant: Tenant) => {
        if (!confirm(`¿Estás seguro que deseas ${tenant.isActive ? "suspender" : "activar"} la cuenta de ${tenant.name || tenant.email}?`)) return;
        try {
            const { data } = await api.patch(`/users/tenants/${tenant.id}/subscription`, {
                isActive: !tenant.isActive,
            });
            updateTenantCache((prev) => prev.map((t) => (t.id === tenant.id ? { ...t, isActive: data.isActive } : t)));
        } catch (e) {
            console.error(e);
            alert("Error al cambiar estado");
        }
    };

    const exportToCSV = () => {
        const headers = ["ID", "Nombre", "Email", "Plan", "Estado", "Vencimiento", "Fecha Registro"];
        const rows = filteredTenants.map((t) => [
            t.id,
            t.name || "Sin nombre",
            t.email,
            PLAN_LABELS[t.plan] || t.plan,
            isTenantActive(t) ? "Activo" : "Suspendido",
            t.subscriptionEndsAt ? new Date(t.subscriptionEndsAt).toLocaleDateString("es-PE") : "Ilimitado",
            new Date(t.createdAt).toLocaleDateString("es-PE"),
        ]);

        const csvContent = [headers.join(","), ...rows.map((row) => row.map((cell) => `"${cell}"`).join(","))].join("\n");
        const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.setAttribute("href", url);
        link.setAttribute("download", `directorio_clientes_${new Date().toISOString().split("T")[0]}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const handleImpersonate = async (tenant: Tenant) => {
        if (!confirm(`Vas a iniciar sesión como el cliente "${tenant.name || tenant.email}". ¿Deseas continuar?`)) return;
        try {
            const { data } = await api.post(`/auth/impersonate/${tenant.id}`);
            clearClientSession();
            if (data?.user) {
                localStorage.setItem("fieldiq_user", JSON.stringify(data.user));
                queryClient.setQueryData(queryKeys.me, data.user);
            }
            window.location.href = "/dashboard";
        } catch (e) {
            console.error(e);
            alert("Error al intentar acceder a la cuenta");
        }
    };

    const kpiCards = [
        { label: "Total Clientes", value: tenants.length, icon: Users, glow: "bg-accent/10", badge: "bg-accent/20 text-accent" },
        { label: "Activos", value: activeTenants, icon: Activity, glow: "bg-green-500/10", badge: "bg-green-500/20 text-green-400" },
        { label: "Suspendidos", value: suspendedTenants, icon: Pause, glow: "bg-red-500/10", badge: "bg-red-500/20 text-red-500" },
        { label: "MRR Est.", value: mrr, prefix: "S/", icon: DollarSign, glow: "bg-emerald-500/10", badge: "bg-emerald-500/20 text-emerald-400" },
    ];

    return (
        <div className="max-w-7xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
            <div>
                <h1 className="text-4xl font-bold tracking-tight text-slate-900 dark:text-white mb-2">Panel de Control Global</h1>
                <p className="text-slate-400 dark:text-slate-500 dark:text-slate-400">Resumen operativo general de todos los clientes (Tenants) en la plataforma PichangaLibre SaaS.</p>
            </div>

            {activeTab === "DIRECTORY" && (
                <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
                    {(expiringTenants.length > 0 || expiredActiveTenants.length > 0) && (
                        <div className="bg-red-500/10 border border-red-500/20 rounded-2xl p-4 flex flex-col md:flex-row gap-4 items-start md:items-center justify-between">
                            <div className="flex gap-3">
                                <AlertCircle className="w-6 h-6 text-red-500 shrink-0 mt-0.5" />
                                <div>
                                    <h3 className="text-red-400 font-bold mb-1">Atención Requerida</h3>
                                    <p className="text-sm text-red-400/80">
                                        Hay {expiredActiveTenants.length} cuentas vencidas y activas, y {expiringTenants.length} cuentas próximas a expirar en los siguientes 7 días.
                                    </p>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* KPIs */}
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                        {kpiCards.map((card) => {
                            const Icon = card.icon;
                            return (
                                <div key={card.label} className="glass p-6 rounded-3xl border border-slate-200 dark:border-white/5 relative overflow-hidden group">
                                    <div className={`absolute top-0 right-0 w-32 h-32 ${card.glow} rounded-bl-full -z-10 group-hover:scale-110 transition-transform duration-500`} />
                                    <div className="flex items-center gap-4 mb-4">
                                        <div className={`w-12 h-12 rounded-2xl ${card.badge} flex items-center justify-center`}><Icon className="w-6 h-6" /></div>
                                        <h3 className="text-sm uppercase tracking-wider font-bold text-slate-400 dark:text-slate-500 dark:text-slate-400">{card.label}</h3>
                                    </div>
                                    <div className="flex items-baseline gap-1">
                                        {card.prefix && <span className="text-xl text-slate-400 dark:text-slate-500 dark:text-slate-400 font-bold">{card.prefix}</span>}
                                        <p className="text-4xl font-bold text-slate-900 dark:text-white">{card.value}</p>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {/* Directory Table */}
                    <div className="glass rounded-3xl border border-slate-200 dark:border-white/5 overflow-hidden flex flex-col">
                        <div className="p-4 sm:p-6 border-b border-slate-200 dark:border-white/5 flex flex-col xl:flex-row gap-4 justify-between items-start xl:items-center bg-slate-100 dark:bg-white/5">
                            <div className="flex items-center gap-3">
                                <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Directorio de Clientes</h2>
                                <span className="bg-slate-200 dark:bg-white/10 text-slate-900 dark:text-white text-xs font-bold px-2.5 py-1 rounded-full">{filteredTenants.length}</span>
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
                                        onClick={exportToCSV}
                                        className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/10 rounded-xl py-2 px-3 text-sm focus:outline-none transition-colors flex items-center gap-2 h-[38px]"
                                        title="Exportar directorio visible a CSV"
                                    >
                                        <Download className="w-4 h-4" />
                                        <span className="hidden sm:inline">Exportar</span>
                                    </button>
                                    <button
                                        onClick={() => setIsCreateModalOpen(true)}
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
                                    ) : filteredTenants.length === 0 ? (
                                        <tr><td colSpan={5} className="p-8 text-center text-slate-400 dark:text-slate-500">No se encontraron clientes que coincidan con los filtros.</td></tr>
                                    ) : (
                                        filteredTenants.map((tenant) => {
                                            const isExpired = tenant.subscriptionEndsAt && new Date(tenant.subscriptionEndsAt) <= new Date();
                                            const [statusText, statusClass, dotClass] = !tenant.isActive
                                                ? ["Suspendido", "bg-red-500/10 text-red-400 border-red-500/20", "bg-red-500"]
                                                : isExpired
                                                    ? ["Expirado", "bg-orange-500/10 text-orange-400 border-orange-500/20", "bg-orange-500"]
                                                    : ["Activo", "bg-green-500/10 text-green-400 border-green-500/20", "bg-green-400"];

                                            return (
                                                <tr key={tenant.id} className="border-b border-slate-200 dark:border-white/5 hover:bg-slate-100 dark:bg-white/5 transition-colors group">
                                                    <td className="p-4 pl-6">
                                                        <div className="font-bold text-slate-900 dark:text-white text-base">{tenant.name || "Sin nombre"}</div>
                                                        <div className="text-xs text-slate-400 dark:text-slate-500 dark:text-slate-400">{tenant.email}</div>
                                                        <div className="text-[10px] text-slate-600 font-mono mt-1">ID: {tenant.id.split("-")[0]}...</div>
                                                    </td>
                                                    <td className="p-4">
                                                        <span className="px-2.5 py-1 rounded-full text-[10px] uppercase font-black tracking-widest bg-accent/10 text-accent border border-accent/20">
                                                            {PLAN_LABELS[tenant.plan] ?? tenant.plan}
                                                        </span>
                                                    </td>
                                                    <td className="p-4">
                                                        <span className={`px-2.5 py-1 rounded-full text-xs font-semibold border inline-flex items-center gap-1.5 ${statusClass}`}>
                                                            <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />
                                                            {statusText}
                                                        </span>
                                                    </td>
                                                    <td className="p-4 text-slate-700 dark:text-slate-300">
                                                        {tenant.subscriptionEndsAt ? (
                                                            <div className="flex flex-col">
                                                                <span>{new Date(tenant.subscriptionEndsAt).toLocaleDateString("es-PE", { day: "2-digit", month: "short", year: "numeric" })}</span>
                                                                <span className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">
                                                                    {new Date(tenant.subscriptionEndsAt) <= new Date()
                                                                        ? <span className="text-red-400 font-bold">Expirado</span>
                                                                        : <LiveCountdown targetDate={tenant.subscriptionEndsAt} compact />}
                                                                </span>
                                                            </div>
                                                        ) : (
                                                            <span className="text-accent/60 italic text-xs">No expira (Ilimitado)</span>
                                                        )}
                                                    </td>
                                                    <td className="p-4 pr-6 text-right">
                                                        <div className="flex items-center justify-end gap-2 transition-opacity">
                                                            <button onClick={() => setManagePermissionsTenant(tenant)} className="p-2 text-cyan-400 hover:text-slate-900 dark:text-white bg-cyan-400/10 hover:bg-cyan-400/20 rounded-xl transition-colors" title="Gestionar Reglas y Permisos Especiales"><Key className="w-4 h-4" /></button>
                                                            <button onClick={() => handleImpersonate(tenant)} className="p-2 text-indigo-400 hover:text-slate-900 dark:text-white bg-indigo-400/10 hover:bg-indigo-400/20 rounded-xl transition-colors" title="Entrar como este cliente (Impersonate)"><LogIn className="w-4 h-4" /></button>
                                                            <button onClick={() => setDetailTenant(tenant)} className="p-2 text-slate-400 dark:text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors" title="Ver detalles"><Eye className="w-4 h-4" /></button>
                                                            <button onClick={() => setEditTenant(tenant)} className="p-2 text-accent hover:text-slate-900 dark:text-white bg-accent/10 hover:bg-accent/20 rounded-xl transition-colors" title="Editar plan y suscripción"><Edit2 className="w-4 h-4" /></button>
                                                            <button
                                                                onClick={() => toggleTenantStatus(tenant)}
                                                                className={`p-2 rounded-xl transition-colors ${tenant.isActive ? "text-orange-400 hover:text-slate-900 dark:text-white bg-orange-400/10 hover:bg-orange-400/20" : "text-green-400 hover:text-slate-900 dark:text-white bg-green-400/10 hover:bg-green-400/20"}`}
                                                                title={tenant.isActive ? "Suspender cuenta" : "Activar cuenta"}
                                                            >
                                                                {tenant.isActive ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {detailTenant && (
                        <TenantDetailModal
                            tenant={detailTenant}
                            onClose={() => setDetailTenant(null)}
                            onEdit={() => {
                                setDetailTenant(null);
                                setEditTenant(detailTenant);
                            }}
                        />
                    )}

                    {editTenant && (
                        <TenantEditModal
                            tenant={editTenant}
                            onClose={() => setEditTenant(null)}
                            onSaved={(updated) => {
                                updateTenantCache((prev) => prev.map((t) => (t.id === updated.id ? { ...t, ...updated } : t)));
                                setEditTenant(null);
                            }}
                        />
                    )}

                    {isCreateModalOpen && (
                        <CreateTenantModal
                            onClose={() => setIsCreateModalOpen(false)}
                            onCreated={(newTenant) => {
                                updateTenantCache((prev) => [newTenant, ...prev]);
                                setIsCreateModalOpen(false);
                            }}
                        />
                    )}

                    {managePermissionsTenant && (
                        <PermissionsModal
                            tenant={managePermissionsTenant}
                            plansData={plansData}
                            onClose={() => setManagePermissionsTenant(null)}
                            onSaved={(tenantId, featureOverrides) => {
                                updateTenantCache((prev) => prev.map((t) => (t.id === tenantId ? { ...t, featureOverrides } : t)));
                                setManagePermissionsTenant(null);
                            }}
                        />
                    )}
                </div>
            )}

            {activeTab === "PLANS" && (
                <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
                    <PlansManagementTab
                        plans={plansData}
                        onPlanUpdate={() => {
                            queryClient.invalidateQueries({ queryKey: queryKeys.plans });
                        }}
                        loading={plansLoading}
                    />
                </div>
            )}

            {activeTab === "AUDIT" && (
                <AuditLogsTab
                    auditLogs={auditLogs}
                    loading={auditLoading}
                    onRefresh={() => {
                        refetchAuditLogs();
                    }}
                />
            )}
        </div>
    );
}

export default function SuperAdminDashboard() {
    return (
        <Suspense
            fallback={
                <div className="flex justify-center items-center h-96">
                    <Loader2 className="w-8 h-8 animate-spin text-accent" />
                </div>
            }
        >
            <SuperAdminDashboardContent />
        </Suspense>
    );
}
