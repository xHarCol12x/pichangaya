"use client";

import React, { useState, useEffect, useMemo } from "react";
import { keepPreviousData, useQueryClient } from "@tanstack/react-query";
import { Plus, Calendar as CalendarIcon, Loader2, AlertCircle, ChevronLeft, ChevronRight, Lock } from "lucide-react";
import { bookings as bookingsApi } from "@/lib/api";
import ConfirmModal from "@/components/ui/ConfirmModal";
import UpgradeModal from "@/components/ui/UpgradeModal";
import BookingFormModal from "@/components/bookings/BookingFormModal";
import BookingDetailModal from "@/components/bookings/BookingDetailModal";
import { useVenue } from "@/context/VenueContext";
import NoVenuePlaceholder from "@/components/dashboard/NoVenuePlaceholder";
import {
    queryKeys,
    useBookingsQuery,
    useClientsQuery,
    useCurrentUser,
    useFieldsQuery,
    type PaginatedBookingsResponse,
} from "@/hooks/useQueries";
import type { Booking, Field, Client, PlanType, BookingStatus } from "@/types";
import { BookingCards } from "@/components/bookings/BookingCards";
import { BookingsTable } from "@/components/bookings/BookingsTable";
import { parseFeatureOverrides } from "@/lib/feature-overrides";

interface BookingFormPayload {
    scheduleChanged?: boolean;
    fieldId: string;
    startTime: string;
    duration: number;
    status: BookingStatus;
    totalPrice: number;
    clientId: string;
    paymentMethod: string;
}

const PAGE_LIMIT = 20;

export default function BookingsPage() {
    const queryClient = useQueryClient();
    const { selectedVenueId, venues: myVenues, isLoadingVenues } = useVenue();
    const { data: currentUser } = useCurrentUser();

    const [page, setPage] = useState(1);
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Modal states
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [bookingToEdit, setBookingToEdit] = useState<Booking | null>(null);
    const [bookingToDelete, setBookingToDelete] = useState<Booking | null>(null);
    const [bookingToView, setBookingToView] = useState<Booking | null>(null);
    const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);
    const [upgradeMessage, setUpgradeMessage] = useState("");

    useEffect(() => {
        setPage(1);
    }, [selectedVenueId]);

    const { data: fields = [], isLoading: isLoadingFields } = useFieldsQuery(
        selectedVenueId,
        Boolean(selectedVenueId),
    );

    const { data: clientsList = [] } = useClientsQuery<Client[]>(
        { venueId: selectedVenueId ?? undefined, limit: 200 },
        Boolean(selectedVenueId),
    );

    const {
        data: paginatedRes,
        isLoading: isLoadingBookings,
        isFetching: isFetchingBookings,
    } = useBookingsQuery<PaginatedBookingsResponse<Booking>>(
        {
            venueId: selectedVenueId ?? undefined,
            page,
            limit: PAGE_LIMIT,
            sortOrder: "desc",
        },
        Boolean(selectedVenueId),
        {
            placeholderData: keepPreviousData,
        },
    );

    const bookings = useMemo<Booking[]>(() => {
        const raw = paginatedRes?.data ?? [];
        return raw.map((b) => ({
            ...b,
            field: b.field || fields.find((f) => f.id === b.fieldId) || ({ name: "Cancha eliminada" } as Field),
        }));
    }, [paginatedRes?.data, fields]);

    const meta = paginatedRes?.meta ?? {
        total: 0,
        page,
        limit: PAGE_LIMIT,
        totalPages: 1,
        currentMonthCount: 0,
    };

    const userPlan = String(currentUser?.plan || "basic").toLowerCase() as PlanType;
    const planPermissions = currentUser?.planPermissions || {};
    const featureOverrides = useMemo(
        () => parseFeatureOverrides(currentUser?.featureOverrides),
        [currentUser?.featureOverrides],
    );

    const invalidateBookings = async () => {
        await Promise.all([
            queryClient.invalidateQueries({ queryKey: ["bookings"] }),
            queryClient.invalidateQueries({ queryKey: queryKeys.venues }),
        ]);
    };

    const handleSaveApi = async (formData: BookingFormPayload, targetId?: string) => {
        setIsSubmitting(true);
        try {
            const startDate = new Date(formData.startTime);
            const endDate = new Date(startDate.getTime() + formData.duration * 60000);

            const schedule = {
                fieldId: formData.fieldId,
                startTime: startDate.toISOString(),
                endTime: endDate.toISOString(),
            };
            const details = {
                status: formData.status,
                paymentMethod: formData.paymentMethod || undefined,
            };

            // The form works in whole minutes, so an untouched schedule is not sent back
            const res = targetId
                ? await bookingsApi.update(targetId, {
                      ...details,
                      ...(formData.scheduleChanged ? schedule : {}),
                      clientId: formData.clientId || null,
                  })
                : await bookingsApi.create({
                      ...details,
                      ...schedule,
                      totalPrice: Number(formData.totalPrice),
                      clientId: formData.clientId || undefined,
                  });

            return res.data;
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDelete = async () => {
        if (!bookingToDelete) return;
        setIsSubmitting(true);
        try {
            await bookingsApi.delete(bookingToDelete.id);
            setBookingToDelete(null);
            await invalidateBookings();
        } catch (error) {
            console.error("Error deleting booking", error);
        } finally {
            setIsSubmitting(false);
        }
    };

    const canCreateBooking = useMemo(() => {
        const maxBookings =
            currentUser?.planPermissions?.limitBookings ??
            currentUser?.planDetails?.limitBookings ??
            (userPlan === "basic" ? 200 : userPlan === "free_trial" || userPlan === "starter" ? 50 : 9999);
        return meta.currentMonthCount < maxBookings;
    }, [currentUser, meta.currentMonthCount, userPlan]);

    const canDeleteBookings =
        userPlan === "pro" ||
        userPlan === "enterprise" ||
        featureOverrides?.canDeleteBookings === true ||
        planPermissions?.canDeleteBookings === true;

    const openCreateModal = () => {
        if (!canCreateBooking) {
            setUpgradeMessage("Su plan actual solo permite un máximo de reservas por mes. Mejora a PRO para reservas ilimitadas.");
            setIsUpgradeModalOpen(true);
            return;
        }

        setBookingToEdit(null);
        setIsModalOpen(true);
    };

    const openEditModal = (booking: Booking) => {
        setBookingToEdit(booking);
        setIsModalOpen(true);
    };

    const isInitialLoading =
        isLoadingVenues || (Boolean(selectedVenueId) && (isLoadingFields || (isLoadingBookings && !paginatedRes)));

    if (isInitialLoading) {
        return (
            <div className="flex h-64 items-center justify-center">
                <Loader2 className="w-8 h-8 animate-spin text-accent" />
            </div>
        );
    }

    if (myVenues.length === 0) {
        return <NoVenuePlaceholder />;
    }

    return (
        <div className="max-w-7xl mx-auto space-y-6 sm:space-y-8 animate-in fade-in duration-700 w-full overflow-hidden px-1 sm:px-0">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                    <h1 className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tighter uppercase">Reservas</h1>
                    <p className="text-slate-500 dark:text-slate-400 text-xs sm:text-sm font-medium">Administra los turnos de tus canchas con precisión.</p>
                </div>
                <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto">
                    {userPlan === "pro" || userPlan === "enterprise" || featureOverrides?.canExportData || planPermissions?.canExportData ? (
                        <button className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 px-4 py-2.5 rounded-xl font-bold hover:bg-slate-50 dark:hover:bg-white/10 transition-all shadow-sm active:scale-95">
                            <span className="text-[10px] tracking-wider uppercase font-black px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/5 border border-divider">CSV</span>
                            <span className="text-sm">Exportar</span>
                        </button>
                    ) : (
                        <button disabled className="hidden sm:flex items-center gap-2 bg-slate-100 dark:bg-slate-900/50 border border-transparent text-slate-400 dark:text-slate-600 px-4 py-2.5 rounded-xl font-bold cursor-not-allowed opacity-50">
                            <Lock className="w-4 h-4" /> <span className="text-sm">Exportar</span>
                        </button>
                    )}
                    <button
                        onClick={openCreateModal}
                        disabled={!canCreateBooking || isSubmitting}
                        className="flex-[2] sm:flex-none flex items-center justify-center gap-2 bg-[#cafd00] text-slate-950 px-6 py-2.5 rounded-xl font-black hover:bg-[#b8e600] transition-all hover:scale-[1.02] active:scale-95 shadow-lg shadow-[#cafd00]/10 text-sm uppercase tracking-widest disabled:opacity-50"
                    >
                        {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4 stroke-[3]" />}
                        Nueva Reserva
                    </button>
                </div>
            </div>

            {fields.length === 0 && (
                <div className="glass rounded-2xl p-6 text-center border border-amber-500/30 bg-amber-500/5 mb-6">
                    <p className="text-amber-400 text-sm font-bold flex items-center justify-center gap-2">
                        <AlertCircle className="w-4 h-4" /> Debes crear al menos una cancha antes de registrar reservas.
                    </p>
                </div>
            )}

            <div className="glass rounded-[2rem] border border-white/5 overflow-hidden bg-slate-950/20 backdrop-blur-sm shadow-2xl">
                {bookings.length === 0 ? (
                    <div className="py-24 text-center">
                        <CalendarIcon className="w-16 h-16 text-slate-400 dark:text-slate-800 mx-auto mb-6 animate-pulse" />
                        <h3 className="text-xl font-black text-slate-900 dark:text-white mb-2 uppercase tracking-tight">No hay reservas</h3>
                        <p className="text-slate-500 dark:text-slate-500 text-sm">Aún no se han registrado reservas en el sistema.</p>
                        <button onClick={openCreateModal} className="mt-8 text-[#cafd00] text-xs font-black uppercase tracking-[0.2em] hover:underline underline-offset-4">+ Iniciar Primer Turno</button>
                    </div>
                ) : (
                    <>
                        <BookingCards
                            bookings={bookings}
                            canDelete={canDeleteBookings}
                            isSubmitting={isSubmitting}
                            onView={setBookingToView}
                            onEdit={openEditModal}
                            onDelete={setBookingToDelete}
                        />

                        <BookingsTable
                            bookings={bookings}
                            canDelete={canDeleteBookings}
                            isSubmitting={isSubmitting}
                            onView={setBookingToView}
                            onEdit={openEditModal}
                            onDelete={setBookingToDelete}
                        />
                    </>
                )}

                {meta.total > 0 && (
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-6 py-4 border-t border-white/5 bg-white/[0.01]">
                        <p className="text-xs text-slate-400 font-medium flex items-center gap-2">
                            <span>
                                Página <strong className="text-white">{meta.page}</strong> de <strong className="text-white">{meta.totalPages}</strong> — {meta.total} reserva{meta.total !== 1 ? "s" : ""}
                            </span>
                            {isFetchingBookings && <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" />}
                        </p>
                        <div className="flex items-center gap-2">
                            <button
                                onClick={() => setPage((p) => Math.max(1, p - 1))}
                                disabled={page <= 1 || isFetchingBookings}
                                className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-slate-300 hover:bg-white/10 hover:text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                                <ChevronLeft className="w-4 h-4" />
                                Anterior
                            </button>
                            <button
                                onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
                                disabled={page >= meta.totalPages || isFetchingBookings}
                                className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-slate-300 hover:bg-white/10 hover:text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                                Siguiente
                                <ChevronRight className="w-4 h-4" />
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* Modals */}
            {isModalOpen && (
                <BookingFormModal
                    onClose={() => {
                        setIsModalOpen(false);
                        setBookingToEdit(null);
                    }}
                    onSaved={async () => {
                        setIsModalOpen(false);
                        setBookingToEdit(null);
                        await invalidateBookings();
                    }}
                    fields={fields}
                    clientsList={clientsList}
                    isEditMode={!!bookingToEdit}
                    bookingToEdit={bookingToEdit}
                    saveBookingApi={handleSaveApi}
                />
            )}

            {bookingToView && (
                <BookingDetailModal
                    booking={bookingToView}
                    onClose={() => setBookingToView(null)}
                    onPay={async (id, method) => {
                        await bookingsApi.update(id, { paymentMethod: method });
                        await invalidateBookings();
                    }}
                />
            )}

            <ConfirmModal
                isOpen={!!bookingToDelete}
                onClose={() => setBookingToDelete(null)}
                onConfirm={handleDelete}
                title="¿Eliminar reserva?"
                message="Estás a punto de eliminar esta reserva permanentemente."
                confirmText="Sí, eliminar"
                cancelText="Mantener reserva"
                type="danger"
            />

            <UpgradeModal
                isOpen={isUpgradeModalOpen}
                onClose={() => setIsUpgradeModalOpen(false)}
                planName={userPlan}
                description={upgradeMessage}
            />
        </div>
    );
}
