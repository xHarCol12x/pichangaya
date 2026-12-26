"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { bookings as bookingsApi } from "@/lib/api";
import { useTransition } from "@/components/ui/TransitionOverlay";
import BookingFormModal from "@/components/bookings/BookingFormModal";
import BookingDetailModal from "@/components/bookings/BookingDetailModal";
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, Clock, Loader2, Plus, Navigation } from "lucide-react";
import { useVenue } from "@/context/VenueContext";
import NoVenuePlaceholder from "@/components/dashboard/NoVenuePlaceholder";
import { queryKeys, useBookingsQuery, useClientsQuery, useCurrentUser, useFieldsQuery } from "@/hooks/useQueries";
import { CalendarFieldColumn } from "@/components/calendar/CalendarFieldColumn";
import { CurrentTimeLine } from "@/components/calendar/CurrentTimeLine";
import { useBookingDrag } from "@/hooks/useBookingDrag";
import { formatDateHeading, hoursArr } from "@/lib/calendar-grid";
import { parseFeatureOverrides } from "@/lib/feature-overrides";

export default function CalendarPage() {
    const queryClient = useQueryClient();
    const { navigateWithTransition } = useTransition();
    const { selectedVenueId, setSelectedVenueId, venues, isLoadingVenues } = useVenue();
    const { data: currentUser, isLoading: isLoadingUser } = useCurrentUser();

    const [currentDate, setCurrentDate] = useState(new Date());
    const [mounted, setMounted] = useState(false);

    // Modal state
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [bookingToView, setBookingToView] = useState<any | null>(null);
    const [initialFormData, setInitialFormData] = useState<any>(null);

    useEffect(() => {
        setMounted(true);
    }, []);

    const hasAccess = useMemo(() => {
        if (!currentUser) return null;
        const plan = String(currentUser.plan || "basic").toLowerCase();
        const featureOverrides = parseFeatureOverrides(currentUser.featureOverrides);
        const planPermissions = currentUser.planPermissions || {};
        return (
            plan === "pro" ||
            plan === "enterprise" ||
            Boolean(featureOverrides.canViewCalendar) ||
            Boolean(planPermissions.canViewCalendar)
        );
    }, [currentUser]);

    const { dayStartIso, dayEndIso, currentDayKey } = useMemo(() => {
        const start = new Date(currentDate);
        start.setHours(0, 0, 0, 0);
        const end = new Date(currentDate);
        end.setHours(23, 59, 59, 999);
        const year = currentDate.getFullYear();
        const month = String(currentDate.getMonth() + 1).padStart(2, "0");
        const day = String(currentDate.getDate()).padStart(2, "0");
        return {
            dayStartIso: start.toISOString(),
            dayEndIso: end.toISOString(),
            currentDayKey: `${year}-${month}-${day}`,
        };
    }, [currentDate]);

    const queriesEnabled = Boolean(hasAccess && selectedVenueId);

    const { data: fields = [], isLoading: isLoadingFields } = useFieldsQuery(
        selectedVenueId,
        queriesEnabled,
    );

    const { data: clientsList = [] } = useClientsQuery<any[]>(
        { venueId: selectedVenueId ?? undefined, limit: 200 },
        queriesEnabled,
    );

    const { data: rawBookings = [], isLoading: isLoadingBookings } = useBookingsQuery<any[]>(
        {
            venueId: selectedVenueId ?? undefined,
            from: dayStartIso,
            to: dayEndIso,
        },
        queriesEnabled,
        {
            refetchInterval: 60_000,
            refetchIntervalInBackground: false,
        },
    );

    const bookings = useMemo(() => {
        const list = Array.isArray(rawBookings) ? rawBookings : [];
        return list.filter((b: any) => {
            if (b.status === "CANCELLED") return false;
            const bDate = new Date(b.startTime);
            const bYear = bDate.getFullYear();
            const bMonth = String(bDate.getMonth() + 1).padStart(2, "0");
            const bDay = String(bDate.getDate()).padStart(2, "0");
            return `${bYear}-${bMonth}-${bDay}` === currentDayKey;
        });
    }, [rawBookings, currentDayKey]);

    const invalidateBookings = async () => {
        await Promise.all([
            queryClient.invalidateQueries({ queryKey: ["bookings"] }),
            queryClient.invalidateQueries({ queryKey: queryKeys.venues }),
        ]);
    };

    const drag = useBookingDrag({ bookings, currentDate, onMoved: invalidateBookings });

    const handlePrevDay = () => {
        const date = new Date(currentDate);
        date.setDate(date.getDate() - 1);
        setCurrentDate(date);
    };

    const handleNextDay = () => {
        const date = new Date(currentDate);
        date.setDate(date.getDate() + 1);
        setCurrentDate(date);
    };

    const handleToday = () => {
        setCurrentDate(new Date());
    };

    const handleEmptySlotClick = (fieldId: string, hour: number) => {
        const clickedDate = new Date(currentDate);
        clickedDate.setHours(hour, 0, 0, 0);

        setInitialFormData({
            fieldId,
            startTime: clickedDate,
        });
        setIsFormOpen(true);
    };

    if (!mounted || isLoadingUser) {
        return (
            <div className="flex items-center justify-center min-h-[60vh]">
                <Loader2 className="w-8 h-8 text-accent animate-spin" />
            </div>
        );
    }

    if (hasAccess === false) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[60vh] text-center space-y-6 animate-in fade-in zoom-in-95 duration-500">
                <div className="w-24 h-24 bg-accent/10 rounded-3xl rotate-12 flex items-center justify-center shadow-[0_0_40px_rgba(56,189,248,0.15)]">
                    <CalendarIcon className="w-10 h-10 text-accent -rotate-12" />
                </div>
                <div className="max-w-md mx-auto space-y-4">
                    <h2 className="text-3xl font-black text-white tracking-tight">Acceso Exclusivo</h2>
                    <p className="text-slate-400 leading-relaxed text-lg">
                        La <span className="text-accent font-semibold">Agenda Visual</span> está diseñada para administrar múltiples canchas visualmente. Mejora tu plan a <span className="text-white font-bold">PRO</span> o superior para desbloquearla.
                    </p>
                </div>
            </div>
        );
    }

    if (!isLoadingVenues && venues.length === 0) {
        return (
            <NoVenuePlaceholder
                message="Necesitas registrar tu sede deportiva principal antes de poder ver la agenda visual."
                icon={CalendarIcon}
            />
        );
    }

    const showInitialSpinner = isLoadingVenues || isLoadingFields || isLoadingBookings || drag.isMutating;

    return (
        <div className="flex flex-col h-[calc(100vh-6rem)]">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 shrink-0">
                <div>
                    <h1 className="text-4xl font-black text-white font-space-grotesk tracking-tighter flex items-center gap-3 uppercase">
                        <CalendarIcon className="w-8 h-8 text-[#cafd00]" />
                        Visual Agenda
                    </h1>
                    <p className="text-[#adaaaa] font-mono text-[10px] uppercase tracking-widest mt-1">Strategic Operations // Daily Control</p>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        onClick={handleToday}
                        className="px-4 py-2 text-sm font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors"
                    >
                        Hoy
                    </button>
                    <div className="flex items-center bg-[#1a1919] border border-[#484847]/30 rounded-xl p-1 shadow-sm">
                        <button onClick={handlePrevDay} className="p-2 text-[#adaaaa] hover:text-white hover:bg-white/5 rounded-lg transition-colors">
                            <ChevronLeft className="w-4 h-4" />
                        </button>
                        <span className="px-4 text-sm font-black text-white font-space-grotesk tracking-tight min-w-[220px] text-center uppercase">
                            {formatDateHeading(currentDate)}
                        </span>
                        <button onClick={handleNextDay} className="p-2 text-[#adaaaa] hover:text-white hover:bg-white/5 rounded-lg transition-colors">
                            <ChevronRight className="w-4 h-4" />
                        </button>
                    </div>
                    <button
                        onClick={() => navigateWithTransition("/dashboard/bookings")}
                        className="p-2 ml-2 bg-accent/10 text-accent hover:bg-accent hover:text-slate-950 rounded-xl transition-colors hidden md:flex"
                        title="Ir a Tabla de Reservas"
                    >
                        <Plus className="w-5 h-5" />
                    </button>
                </div>
            </div>

            {/* Config & Summary */}
            <div className="bg-[#1a1919]/80 backdrop-blur-xl border border-[#484847]/30 p-3 rounded-2xl mb-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shrink-0">
                <div className="flex flex-wrap items-center gap-2">
                    <Navigation className="w-5 h-5 text-[#cafd00] shrink-0" />
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1">
                        {venues.map((v) => (
                            <button
                                key={v.id}
                                onClick={() => setSelectedVenueId(v.id)}
                                className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all whitespace-nowrap ${
                                    selectedVenueId === v.id
                                        ? "bg-[#cafd00] text-[#0e0e0e] shadow-[0_0_15px_rgba(202,253,0,0.3)]"
                                        : "bg-white/5 text-[#adaaaa] hover:text-white hover:bg-white/10"
                                }`}
                            >
                                {v.name}
                            </button>
                        ))}
                    </div>
                </div>
                <div className="flex items-center gap-4 text-[9px] font-black uppercase tracking-widest text-[#777575]">
                    <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#cafd00] shadow-[0_0_8px_rgba(202,253,0,0.5)]"></span> Confirmed</div>
                    <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-orange-500 shadow-[0_0_8px_rgba(249,115,22,0.5)]"></span> Pending</div>
                </div>
            </div>

            {/* Calendar Grid */}
            <div className="flex-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-3xl overflow-hidden flex flex-col shadow-xl shadow-slate-200/40 dark:shadow-none relative">
                {showInitialSpinner && (
                    <div className="absolute inset-0 bg-white/50 dark:bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center">
                        <Loader2 className="w-8 h-8 text-accent animate-spin" />
                    </div>
                )}

                {/* Headers (Fields) */}
                <div className="flex border-b border-[#484847]/30 bg-[#151515] shrink-0">
                    <div className="w-20 shrink-0 border-r border-[#484847]/30 flex items-center justify-center">
                        <Clock className="w-4 h-4 text-[#777575]" />
                    </div>
                    <div className="flex-1 flex overflow-x-auto no-scrollbar scroll-smooth">
                        {fields.length === 0 ? (
                            <div className="flex-1 py-4 text-center text-[10px] font-mono uppercase tracking-widest text-[#777575]">No sectors operational</div>
                        ) : (
                            fields.map((f: any) => (
                                <div key={f.id} className="flex-1 min-w-[200px] py-4 text-center border-r border-[#484847]/30 last:border-0 font-black text-white font-space-grotesk tracking-tighter text-sm uppercase">
                                    {f.name}
                                </div>
                            ))
                        )}
                    </div>
                </div>

                {/* Body (Hours x Fields) */}
                <div className="flex-1 overflow-y-auto overflow-x-hidden relative scroll-smooth group">
                    <div className="flex min-w-full">
                        {/* Time labels column */}
                        <div className="w-20 shrink-0 border-r border-[#484847]/30 bg-[#0e0e0e]">
                            {hoursArr.map((hour) => (
                                <div key={`label-${hour}`} className="h-[80px] border-b border-[#484847]/10 relative">
                                    <span className="absolute -top-3 left-0 right-0 text-center text-[9px] font-mono font-black text-[#777575] bg-[#0e0e0e]">
                                        {hour === 12 ? "12:00 PM" : hour > 12 ? `${hour - 12}:00 PM` : `${hour}:00 AM`}
                                    </span>
                                </div>
                            ))}
                        </div>

                        {/* Column per Field */}
                        <div className="flex flex-1 relative bg-slate-50/30 dark:bg-slate-900/30">
                            <div className="absolute inset-0 pointer-events-none">
                                {hoursArr.map((hour) => (
                                    <React.Fragment key={`grid-${hour}`}>
                                        <div className="h-[40px] border-b border-slate-200/50 dark:border-white/[0.02]" />
                                        <div className="h-[40px] border-b border-slate-200 dark:border-white/[0.05]" />
                                    </React.Fragment>
                                ))}
                            </div>

                            {/* Current Time Indicator Line */}
                            <CurrentTimeLine currentDate={currentDate} />

                            {fields.map((field: any) => (
                                <CalendarFieldColumn
                                    key={`col-${field.id}`}
                                    field={field}
                                    bookings={bookings.filter((b: any) => b.fieldId === field.id)}
                                    drag={drag}
                                    onOpenBooking={setBookingToView}
                                    onEmptySlot={(hour) => handleEmptySlotClick(field.id, hour)}
                                />
                            ))}
                        </div>
                    </div>
                </div>
            </div>

            {isFormOpen && (
                <BookingFormModal
                    onClose={() => setIsFormOpen(false)}
                    onSaved={async () => {
                        setIsFormOpen(false);
                        await invalidateBookings();
                    }}
                    initialData={initialFormData}
                    fields={fields}
                    clientsList={clientsList}
                    saveBookingApi={async (form: any) => {
                        const startDate = new Date(form.startTime);
                        const endDate = new Date(startDate.getTime() + form.duration * 60000);
                        const payload = {
                            fieldId: form.fieldId,
                            startTime: startDate.toISOString(),
                            endTime: endDate.toISOString(),
                            status: form.status,
                            totalPrice: Number(form.totalPrice),
                            paymentMethod: form.paymentMethod || undefined,
                            clientId: form.clientId || undefined,
                        };
                        const res = await bookingsApi.create(payload);
                        return res.data;
                    }}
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
        </div>
    );
}
