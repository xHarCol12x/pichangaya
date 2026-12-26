"use client";

import React, { useState, useEffect, useMemo } from "react";
import { keepPreviousData, useQueryClient } from "@tanstack/react-query";
import {
    Users,
    Loader2,
    Plus,
    Phone,
    Search,
    X,
    CalendarCheck,
    DollarSign,
    TrendingUp,
    ChevronLeft,
    ChevronRight,
} from "lucide-react";
import { clients as clientsApi } from "@/lib/api";
import ConfirmModal from "@/components/ui/ConfirmModal";
import { useVenue } from "@/context/VenueContext";
import NoVenuePlaceholder from "@/components/dashboard/NoVenuePlaceholder";
import {
    queryKeys,
    useClientsQuery,
    useCurrentUser,
    type ClientWithStats,
    type PaginatedClientsResponse,
} from "@/hooks/useQueries";
import { ClientAvatar } from "@/components/clients/ClientAvatar";
import { ClientDetailPanel } from "@/components/clients/ClientDetailPanel";
import { ClientFormModal } from "@/components/clients/ClientFormModal";
import { resolveClientMetrics } from "@/lib/client-metrics";
import { parseFeatureOverrides } from "@/lib/feature-overrides";

const PAGE_LIMIT = 20;

export default function ClientsPage() {
    const queryClient = useQueryClient();
    const { selectedVenueId, venues: myVenues, isLoadingVenues } = useVenue();
    const { data: currentUser } = useCurrentUser();

    const [search, setSearch] = useState("");
    const [debouncedSearch, setDebouncedSearch] = useState("");
    const [page, setPage] = useState(1);

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);

    // Modal states
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [clientToEdit, setClientToEdit] = useState<ClientWithStats | null>(null);
    const [clientToDelete, setClientToDelete] = useState<ClientWithStats | null>(null);
    const [selectedClient, setSelectedClient] = useState<ClientWithStats | null>(null);

    const emptyForm = { name: "", phone: "", email: "", notes: "" };
    const [form, setForm] = useState(emptyForm);

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(search.trim());
        }, 300);
        return () => clearTimeout(timer);
    }, [search]);

    useEffect(() => {
        setPage(1);
    }, [selectedVenueId, debouncedSearch]);

    const {
        data: paginatedRes,
        isLoading: isLoadingClients,
        isFetching: isFetchingClients,
    } = useClientsQuery<PaginatedClientsResponse<ClientWithStats>>(
        {
            venueId: selectedVenueId ?? undefined,
            search: debouncedSearch || undefined,
            page,
            limit: PAGE_LIMIT,
        },
        Boolean(selectedVenueId),
        {
            placeholderData: keepPreviousData,
        },
    );

    const clientsList = paginatedRes?.data ?? [];
    const meta = paginatedRes?.meta;
    const summary = meta?.summary ?? {
        totalClients: 0,
        totalBookings: 0,
        totalRevenue: 0,
        newThisMonth: 0,
    };

    const activeSelectedClient = useMemo(() => {
        if (!selectedClient) return null;
        return clientsList.find((c) => c.id === selectedClient.id) ?? selectedClient;
    }, [clientsList, selectedClient]);

    const userPlan = String(currentUser?.plan || "basic").toLowerCase();
    const planPermissions = currentUser?.planPermissions || {};
    const featureOverrides = useMemo(
        () => parseFeatureOverrides(currentUser?.featureOverrides),
        [currentUser?.featureOverrides],
    );

    const invalidateClients = async () => {
        await Promise.all([
            queryClient.invalidateQueries({ queryKey: ["clients"] }),
            queryClient.invalidateQueries({ queryKey: queryKeys.venues }),
        ]);
    };

    const openCreate = () => {
        setClientToEdit(null);
        setForm(emptyForm);
        setSaveError(null);
        setIsModalOpen(true);
    };

    const openEdit = (client: ClientWithStats) => {
        setClientToEdit(client);
        setForm({
            name: client.name,
            phone: client.phone,
            email: client.email || "",
            notes: client.notes || "",
        });
        setSaveError(null);
        setIsModalOpen(true);
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaveError(null);
        setIsSubmitting(true);
        try {
            const payload = {
                name: form.name,
                phone: form.phone,
                email: form.email || undefined,
                notes: form.notes || undefined,
            };
            if (clientToEdit) {
                await clientsApi.update(clientToEdit.id, payload);
                if (selectedClient?.id === clientToEdit.id) {
                    setSelectedClient({ ...clientToEdit, ...payload });
                }
            } else {
                if (!selectedVenueId) throw new Error("No hay sede seleccionada");
                await clientsApi.create({ ...payload, venueId: selectedVenueId });
            }

            setIsModalOpen(false);
            await invalidateClients();
        } catch (err: any) {
            const msg = err?.response?.data?.message || err?.message || "Error al guardar.";
            setSaveError(typeof msg === "string" ? msg : JSON.stringify(msg));
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDelete = async () => {
        if (!clientToDelete) return;
        try {
            await clientsApi.delete(clientToDelete.id);
            if (selectedClient?.id === clientToDelete.id) setSelectedClient(null);
            setClientToDelete(null);
            await invalidateClients();
        } catch (e) {
            console.error(e);
        }
    };

    const isInitialLoading =
        isLoadingVenues || (Boolean(selectedVenueId) && isLoadingClients && !paginatedRes);

    if (isInitialLoading) {
        return (
            <div className="flex h-64 items-center justify-center">
                <Loader2 className="w-8 h-8 animate-spin text-accent" />
            </div>
        );
    }

    if (myVenues.length === 0) {
        return (
            <NoVenuePlaceholder
                message="Necesitas registrar tu sede deportiva principal antes de poder gestionar tus contactos y clientes."
                icon={Users}
            />
        );
    }

    const isPremium = userPlan === "pro" || userPlan === "enterprise";
    const totalPages = meta?.totalPages ?? 1;
    const totalMatches = meta?.total ?? clientsList.length;

    return (
        <div className="max-w-7xl mx-auto space-y-8">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-black text-slate-900 dark:text-white tracking-tight">Clientes</h1>
                    <p className="text-slate-500 dark:text-slate-400 mt-1 text-sm">
                        {summary.totalClients} contacto{summary.totalClients !== 1 ? "s" : ""} registrado{summary.totalClients !== 1 ? "s" : ""}
                    </p>
                </div>
                <button
                    onClick={openCreate}
                    className="flex items-center gap-2 bg-accent text-slate-950 px-5 py-2.5 rounded-xl font-bold hover:bg-accent/90 transition-all hover:scale-105 active:scale-95 text-sm"
                >
                    <Plus className="w-4 h-4" /> Nuevo Cliente
                </button>
            </div>

            {/* KPI Row (Server-Computed Summary) */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                    { label: "Total Clientes", value: summary.totalClients, icon: Users, color: "#38bdf8" },
                    { label: "Reservas Totales", value: summary.totalBookings, icon: CalendarCheck, color: "#818cf8" },
                    { label: "Ingresos Generados", value: `S/ ${summary.totalRevenue.toLocaleString()}`, icon: DollarSign, color: "#10b981" },
                    { label: "Nuevos este mes", value: summary.newThisMonth, icon: TrendingUp, color: "#f59e0b" },
                ].map((kpi) => (
                    <div key={kpi.label} className="glass rounded-2xl p-5 border border-slate-200 dark:border-white/5 bg-slate-50 dark:bg-transparent relative overflow-hidden group">
                        <div className="absolute -top-4 -right-4 w-16 h-16 rounded-full blur-2xl opacity-10 group-hover:opacity-20 transition-opacity" style={{ background: kpi.color }} />
                        <div className="w-9 h-9 rounded-xl flex items-center justify-center mb-3" style={{ background: `${kpi.color}18`, border: `1px solid ${kpi.color}30` }}>
                            <kpi.icon className="w-4 h-4" style={{ color: kpi.color }} />
                        </div>
                        <p className="text-slate-500 dark:text-slate-500 text-xs font-bold uppercase tracking-wider">{kpi.label}</p>
                        <p className="text-2xl font-black text-slate-900 dark:text-white mt-0.5">{kpi.value}</p>
                    </div>
                ))}
            </div>

            {/* Search */}
            <div className="relative">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 dark:text-slate-500" />
                <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Buscar por nombre, teléfono o email..."
                    className="w-full bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 rounded-xl pl-11 pr-10 py-3 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-all text-sm shadow-sm dark:shadow-none"
                />
                {isFetchingClients ? (
                    <Loader2 className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-accent animate-spin" />
                ) : search ? (
                    <button onClick={() => setSearch("")} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors">
                        <X className="w-4 h-4" />
                    </button>
                ) : null}
            </div>

            {/* Client Grid + Detail Panel */}
            {clientsList.length === 0 ? (
                <div className="py-20 text-center border-2 border-dashed border-slate-200 dark:border-white/5 bg-slate-50 dark:bg-transparent rounded-3xl">
                    <Users className="w-10 h-10 text-slate-400 dark:text-slate-600 mx-auto mb-3" />
                    <p className="text-slate-500 dark:text-slate-400 font-medium">{debouncedSearch ? "Sin resultados para tu búsqueda" : "Aún no tienes clientes registrados"}</p>
                    {!debouncedSearch && (
                        <button onClick={openCreate} className="mt-4 text-accent text-sm font-bold hover:underline">
                            + Registrar primer cliente
                        </button>
                    )}
                </div>
            ) : (
                <div className="space-y-4">
                    <div className="flex gap-6">
                        {/* List */}
                        <div className={`${activeSelectedClient ? "hidden md:flex md:flex-col" : "flex flex-col"} gap-3 w-full md:w-[420px] flex-shrink-0`}>
                            {clientsList.map((client) => {
                                const stats = resolveClientMetrics(client);
                                const isSelected = activeSelectedClient?.id === client.id;
                                return (
                                    <div
                                        key={client.id}
                                        onClick={() => setSelectedClient(isSelected ? null : client)}
                                        className={`glass p-5 rounded-2xl border cursor-pointer transition-all duration-200 group ${isSelected ? "border-accent/50 bg-accent/5 shadow-[0_0_30px_rgba(56,189,248,0.08)]" : "border-slate-200 dark:border-white/5 hover:border-slate-300 dark:hover:border-white/20 bg-white dark:bg-transparent"}`}
                                    >
                                        <div className="flex items-center gap-4">
                                            <ClientAvatar name={client.name} size="sm" />
                                            <div className="flex-1 min-w-0">
                                                <p className="font-bold text-slate-900 dark:text-white truncate">{client.name}</p>
                                                <p className="text-slate-500 dark:text-slate-400 text-xs flex items-center gap-1 truncate mt-0.5">
                                                    <Phone className="w-3 h-3" /> {client.phone}
                                                </p>
                                            </div>
                                            <div className="text-right flex-shrink-0">
                                                <p className="text-xs text-slate-500">{stats.count} reserva{stats.count !== 1 ? "s" : ""}</p>
                                                <p className="text-sm font-bold text-slate-900 dark:text-white">S/ {stats.total.toFixed(0)}</p>
                                            </div>
                                            <ChevronRight className={`w-4 h-4 text-slate-400 dark:text-slate-600 transition-transform ${isSelected ? "rotate-90 text-accent" : "group-hover:translate-x-0.5"}`} />
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        {/* Detail Panel */}
                        {activeSelectedClient && (
                            <ClientDetailPanel
                                client={activeSelectedClient}
                                isPremium={isPremium}
                                canSendWhatsapp={featureOverrides?.canSendWhatsapp === true || planPermissions?.canSendWhatsapp === true || isPremium}
                                onClose={() => setSelectedClient(null)}
                                onEdit={() => openEdit(activeSelectedClient)}
                                onDelete={() => {
                                    setClientToDelete(activeSelectedClient);
                                    setSelectedClient(null);
                                }}
                            />
                        )}
                    </div>

                    {/* Pagination Bar */}
                    {totalMatches > 0 && (
                        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                Página <strong className="text-slate-900 dark:text-white">{meta?.page ?? page}</strong> de <strong className="text-slate-900 dark:text-white">{totalPages}</strong> — {totalMatches} resultado{totalMatches !== 1 ? "s" : ""}
                            </p>
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                                    disabled={page <= 1 || isFetchingClients}
                                    className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    <ChevronLeft className="w-4 h-4" />
                                    Anterior
                                </button>
                                <button
                                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                                    disabled={page >= totalPages || isFetchingClients}
                                    className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    Siguiente
                                    <ChevronRight className="w-4 h-4" />
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* Create / Edit Modal */}
            {isModalOpen && (
                <ClientFormModal
                    form={form}
                    setForm={setForm}
                    isEditing={!!clientToEdit}
                    isSubmitting={isSubmitting}
                    saveError={saveError}
                    onSubmit={handleSave}
                    onClose={() => setIsModalOpen(false)}
                />
            )}

            <ConfirmModal
                isOpen={!!clientToDelete}
                onClose={() => setClientToDelete(null)}
                onConfirm={handleDelete}
                title="¿Eliminar cliente?"
                message={`Vas a eliminar a "${clientToDelete?.name}". El historial de reservas se mantendrá, pero el cliente ya no aparecerá en el sistema.`}
                confirmText="Sí, eliminar"
                cancelText="Cancelar"
                type="danger"
            />
        </div>
    );
}
