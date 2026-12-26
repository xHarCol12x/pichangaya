"use client";

import React, { useEffect, useState, useMemo, useCallback } from "react";
import { keepPreviousData, useQueryClient } from "@tanstack/react-query";
import { bookings as bookingsApi, type BookingsQueryParams } from "@/lib/api";
import { Toaster, toast } from "sonner";

import type { Booking, Client, PlanType } from "@/types";
import { queryKeys, useBookingsQuery, useClientsQuery, useCurrentUser, useFieldsQuery } from "@/hooks/useQueries";

import {
    KpiStatsWidget,
    LiveFieldsWidget,
    UpcomingBookingsWidget,
    RevenueChartWidget,
    AiInsightWidget,
} from "@/components/dashboard/widgets";
import NoVenuePlaceholder from "@/components/dashboard/NoVenuePlaceholder";
import { useVenue } from "@/context/VenueContext";
import DashboardBookingDetailsModal from "@/components/dashboard/DashboardBookingDetailsModal";
import PaymentConfirmationModal from "@/components/dashboard/PaymentConfirmationModal";
import QuickBookingModal from "@/components/dashboard/QuickBookingModal";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { DashboardWidgets } from "@/components/dashboard/DashboardWidgets";
import { useDashboardLayout } from "@/hooks/useDashboardLayout";
import {
    bookingsWindow,
    fieldsNow,
    filterByRange,
    revenueSeries,
    summarize,
    upcomingBookings,
    type DateRange,
} from "@/lib/dashboard-data";

const formatTime = (iso: string) =>
    new Date(iso).toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit" });

const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString("es-PE", { weekday: "short", day: "numeric", month: "short" });

const DashboardPage = () => {
    const queryClient = useQueryClient();
    const { venues: contextVenues, isLoadingVenues, selectedVenueId } = useVenue();
    const { data: currentUser, isLoading: isLoadingUser } = useCurrentUser();

    const userName = currentUser?.name?.split(" ")[0] || "Admin";
    const plan = String(currentUser?.plan || "basic").toLowerCase().trim() as PlanType;

    const [now, setNow] = useState(new Date());
    const [globalDateRange, setGlobalDateRange] = useState<DateRange>("WEEK");
    const [bookingFilter, setBookingFilter] = useState("ALL");

    const { isEditMode, finalLayouts, setLayouts, handleSaveLayout, handleCancelLayout, toggleEditMode } =
        useDashboardLayout(currentUser, plan);

    const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
    const [showQuickBooking, setShowQuickBooking] = useState(false);
    const [isClosingQB, setIsClosingQB] = useState(false);
    const [actionLoading, setActionLoading] = useState(false);

    const [payModalBooking, setPayModalBooking] = useState<Booking | null>(null);
    const [payLoading, setPayLoading] = useState(false);

    const dayKey = now.toDateString();

    const bookingsParams = useMemo<BookingsQueryParams>(
        () => ({ venueId: selectedVenueId ?? undefined, ...bookingsWindow(globalDateRange, new Date(dayKey)) }),
        [selectedVenueId, globalDateRange, dayKey],
    );

    const { data: allFields = [], isLoading: isLoadingFields } = useFieldsQuery(
        selectedVenueId,
        Boolean(selectedVenueId),
    );

    const { data: allBookingsRaw = [], isLoading: isLoadingBookings } = useBookingsQuery<Booking[]>(
        bookingsParams,
        Boolean(selectedVenueId),
        {
            placeholderData: keepPreviousData,
        },
    );

    const allBookings = useMemo(
        () => (Array.isArray(allBookingsRaw) ? allBookingsRaw : []),
        [allBookingsRaw],
    );

    // Lazy-load clients ONLY when the Quick Booking modal is opened
    const { data: allClientsList = [] } = useClientsQuery<Client[]>(
        { venueId: selectedVenueId ?? undefined, limit: 200 },
        Boolean(selectedVenueId && showQuickBooking),
    );

    useEffect(() => {
        const t = setInterval(() => setNow(new Date()), 60000);
        return () => clearInterval(t);
    }, []);

    const closeQuickBooking = useCallback(() => {
        setIsClosingQB(true);
        setTimeout(() => {
            setShowQuickBooking(false);
            setIsClosingQB(false);
        }, 300);
    }, []);

    const invalidateBookings = useCallback(async () => {
        await Promise.all([
            queryClient.invalidateQueries({ queryKey: ["bookings"] }),
            queryClient.invalidateQueries({ queryKey: queryKeys.venues }),
        ]);
    }, [queryClient]);

    const handlePaymentSubmit = async (method: string) => {
        if (!payModalBooking) return;
        const loadingToast = toast.loading("Procesando pago...");
        setPayLoading(true);
        try {
            await bookingsApi.update(payModalBooking.id, { status: "CONFIRMED", paymentMethod: method });
            toast.success("Pago confirmado correctamente", { id: loadingToast });
            setPayModalBooking(null);
            await invalidateBookings();
        } catch (error) {
            console.error(error);
            toast.error("Error al registrar pago", { id: loadingToast });
        } finally {
            setPayLoading(false);
        }
    };

    const handleLiveAction = async (action: "extend" | "pay" | "finish", booking: Booking, fieldPrice?: number) => {
        const loadingToast = toast.loading("Procesando acción...");
        try {
            if (action === "pay") {
                setPayModalBooking(booking);
                toast.dismiss(loadingToast);
                return;
            } else if (action === "extend") {
                const currentEnd = booking.endTime
                    ? new Date(booking.endTime)
                    : new Date(new Date(booking.startTime).getTime() + 60 * 60000);
                const newEnd = new Date(currentEnd.getTime() + 30 * 60000).toISOString();

                await bookingsApi.update(booking.id, { endTime: newEnd });
                toast.success("Reserva extendida por 30 minutos", { id: loadingToast });
            } else if (action === "finish") {
                await bookingsApi.update(booking.id, { endTime: new Date().toISOString() });
                toast.success("Cancha liberada", { id: loadingToast });
            }
            await invalidateBookings();
        } catch (error) {
            console.error(error);
            toast.error("Error al ejecutar la acción", { id: loadingToast });
        }
    };

    const handleUpdateStatus = async (id: string, newStatus: string) => {
        const loadingToast = toast.loading("Actualizando estado...");
        setActionLoading(true);
        try {
            await bookingsApi.update(id, { status: newStatus });
            setSelectedBooking(null);
            toast.success("Reserva actualizada correctamente", { id: loadingToast });
            await invalidateBookings();
        } catch (error) {
            console.error(error);
            toast.error("Error al actualizar la reserva.", { id: loadingToast });
        } finally {
            setActionLoading(false);
        }
    };

    const dateFilteredBookings = useMemo(
        () => filterByRange(allBookings, globalDateRange, now),
        [allBookings, globalDateRange, now],
    );

    const stats = useMemo(() => summarize(dateFilteredBookings, allFields), [dateFilteredBookings, allFields]);

    const filteredUpcoming = useMemo(
        () => upcomingBookings(dateFilteredBookings, allFields, bookingFilter),
        [dateFilteredBookings, allFields, bookingFilter],
    );

    const chartData = useMemo(
        () => revenueSeries(dateFilteredBookings, globalDateRange, now),
        [dateFilteredBookings, globalDateRange, now],
    );

    const liveFields = useMemo(() => fieldsNow(allFields, allBookings, now), [allFields, allBookings, now]);

    const loading =
        isLoadingVenues ||
        isLoadingUser ||
        (Boolean(selectedVenueId) && (isLoadingFields || isLoadingBookings));

    if (loading) {
        return (
            <div className="space-y-8 animate-in fade-in duration-700">
                <div className="flex flex-col md:flex-row justify-between gap-4 animate-pulse">
                    <div className="space-y-3">
                        <div className="h-10 w-64 bg-foreground/10 rounded-xl" />
                        <div className="h-4 w-48 bg-foreground/5 rounded-md" />
                    </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
                    {[1, 2, 3, 4].map((i) => (
                        <div key={i} className="glass p-6 rounded-[2rem] border border-border h-36 animate-pulse" />
                    ))}
                </div>
            </div>
        );
    }

    if (contextVenues.length === 0) return <NoVenuePlaceholder />;

    return (
        <div className="w-full max-w-full overflow-x-hidden">
            <div className="max-w-7xl mx-auto space-y-6 sm:space-y-8 animate-in fade-in duration-700 w-full px-1 sm:px-0">
                <Toaster theme="dark" position="bottom-right" richColors closeButton />

                <DashboardHeader
                    userName={userName}
                    plan={plan}
                    venueName={contextVenues.find((v) => v.id === selectedVenueId)?.name}
                    dateRange={globalDateRange}
                    setDateRange={setGlobalDateRange}
                    onQuickBooking={() => setShowQuickBooking(true)}
                    isEditMode={isEditMode}
                    onSaveLayout={handleSaveLayout}
                    onCancelLayout={handleCancelLayout}
                    onEditLayout={toggleEditMode}
                />

                <DashboardWidgets
                    isEditMode={isEditMode}
                    layouts={finalLayouts}
                    onLayoutsChange={setLayouts}
                    kpis={<KpiStatsWidget stats={stats} allFieldsLength={allFields.length} />}
                    chart={<RevenueChartWidget globalDateRange={globalDateRange} stats={stats} chartData={chartData} />}
                    insight={<AiInsightWidget plan={plan} venueId={selectedVenueId} />}
                    live={
                        <LiveFieldsWidget
                            liveFields={liveFields}
                            handleLiveAction={handleLiveAction}
                            setShowQuickBooking={setShowQuickBooking}
                        />
                    }
                    upcoming={
                        <UpcomingBookingsWidget
                            filteredUpcoming={filteredUpcoming}
                            bookingFilter={bookingFilter}
                            setBookingFilter={setBookingFilter}
                            setSelectedBooking={setSelectedBooking}
                        />
                    }
                />
            </div>

            <DashboardBookingDetailsModal
                booking={selectedBooking}
                onClose={() => setSelectedBooking(null)}
                onUpdateStatus={handleUpdateStatus}
                actionLoading={actionLoading}
                formatDate={formatDate}
                formatTime={formatTime}
            />

            <PaymentConfirmationModal
                booking={payModalBooking}
                payLoading={payLoading}
                onClose={() => setPayModalBooking(null)}
                onSubmit={handlePaymentSubmit}
            />

            <QuickBookingModal
                isOpen={showQuickBooking}
                isClosing={isClosingQB}
                onClose={closeQuickBooking}
                allFields={allFields}
                allClientsList={allClientsList}
                onSuccess={invalidateBookings}
            />
        </div>
    );
};

export default DashboardPage;
