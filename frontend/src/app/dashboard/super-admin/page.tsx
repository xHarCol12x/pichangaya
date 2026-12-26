"use client";

import React, { useState, useMemo, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Users, Activity, AlertCircle, Pause, DollarSign, Loader2 } from "lucide-react";
import api, { audit, clearClientSession, plans as plansApi } from "@/lib/api";
import { queryKeys } from "@/hooks/useQueries";
import { PLAN_LABELS, PLAN_PRICES, type Tenant } from "@/components/super-admin/types";
import { PermissionsModal } from "@/components/super-admin/PermissionsModal";
import { AuditLogsTab } from "@/components/super-admin/AuditLogsTab";
import { TenantDetailModal } from "@/components/super-admin/TenantDetailModal";
import { TenantEditModal } from "@/components/super-admin/TenantEditModal";
import { CreateTenantModal } from "@/components/super-admin/CreateTenantModal";
import { PlansManagementTab } from "@/components/super-admin/PlansManagementTab";
import { TenantDirectory } from "@/components/super-admin/TenantDirectory";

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
                    <TenantDirectory
                        tenants={filteredTenants}
                        loading={loading}
                        searchTerm={searchTerm}
                        setSearchTerm={setSearchTerm}
                        filterPlan={filterPlan}
                        setFilterPlan={setFilterPlan}
                        filterStatus={filterStatus}
                        setFilterStatus={setFilterStatus}
                        onExport={exportToCSV}
                        onCreate={() => setIsCreateModalOpen(true)}
                        onPermissions={setManagePermissionsTenant}
                        onImpersonate={handleImpersonate}
                        onDetail={setDetailTenant}
                        onEdit={setEditTenant}
                        onToggleStatus={toggleTenantStatus}
                    />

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
