"use client";

import React, { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, MapPin, Loader2, Lock } from "lucide-react";
import { useVenue } from "@/context/VenueContext";

import { venues, getApiErrorMessage, fields as fieldsApi } from "@/lib/api";
import { queryKeys, useCurrentUser, useFieldsQuery } from "@/hooks/useQueries";
import { Toaster, toast } from "sonner";
import ConfirmModal from "@/components/ui/ConfirmModal";
import UpgradeModal from "@/components/ui/UpgradeModal";
import { FieldCard } from "@/components/fields/FieldCard";
import { FieldFormModal } from "@/components/fields/FieldFormModal";
import { VenueFormModal } from "@/components/fields/VenueFormModal";

export default function FieldsPage() {
    const queryClient = useQueryClient();
    const { data: currentUser } = useCurrentUser();

    // Global Venue Context
    const { selectedVenueId, selectedVenue: myVenue, venues: myVenues, isLoadingVenues, refreshVenues } = useVenue();

    const { data: fields = [], isLoading } = useFieldsQuery(selectedVenueId, Boolean(selectedVenueId));

    const plan = String(currentUser?.plan || "basic").toLowerCase();
    const featureOverrides: any = currentUser?.featureOverrides || {};
    const planPermissions: any = currentUser?.planPermissions || {};
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Modal states
    const [isVenueModalOpen, setIsVenueModalOpen] = useState(false);
    const [isFieldModalOpen, setIsFieldModalOpen] = useState(false);
    const [fieldToEdit, setFieldToEdit] = useState<any>(null);
    const [fieldToDelete, setFieldToDelete] = useState<any>(null);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);
    const [upgradeMessage, setUpgradeMessage] = useState("");

    // Form data
    const [venueForm, setVenueForm] = useState({ name: "", address: "" });
    const [fieldForm, setFieldForm] = useState({ name: "", type: "Fútbol 5", surface: "Sintético", pricePerHour: 0 });

    // Field changes also affect the venue counters shown elsewhere
    const invalidateFields = async () => {
        await Promise.all([
            queryClient.invalidateQueries({ queryKey: ["fields"] }),
            queryClient.invalidateQueries({ queryKey: queryKeys.venues }),
        ]);
    };

    const handleCreateVenue = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSubmitting(true);
        try {
            await venues.create(venueForm);
            await refreshVenues();
            setIsVenueModalOpen(false);
            setVenueForm({ name: "", address: "" });
        } catch (error) {
            console.error("Error creating venue", error);
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleSaveField = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaveError(null);
        setIsSubmitting(true);
        try {
            const data = { ...fieldForm, pricePerHour: Number(fieldForm.pricePerHour) };
            if (fieldToEdit) {
                await fieldsApi.update(fieldToEdit.id, data);
            } else {
                if (!selectedVenueId) throw new Error("No hay sede seleccionada");
                await fieldsApi.create({ ...data, venueId: selectedVenueId });
            }
            await invalidateFields();

            setIsFieldModalOpen(false);
            setFieldToEdit(null);
            setSaveError(null);
            setFieldForm({ name: "", type: "Fútbol 5", surface: "Sintético", pricePerHour: 0 });
        } catch (error: any) {
            console.error("Error saving field", error);
            const msg = error?.response?.data?.message || error?.message || "Error al guardar. Reintenta.";
            setSaveError(typeof msg === 'string' ? msg : JSON.stringify(msg));
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDeleteField = async () => {
        if (!fieldToDelete) return;
        try {
            await fieldsApi.delete(fieldToDelete.id);
            setFieldToDelete(null);
            await invalidateFields();
        } catch (error) {
            toast.error(getApiErrorMessage(error, "No se pudo eliminar la cancha."));
        }
    };

    const openCreateFieldModal = () => {
        setFieldToEdit(null);
        setFieldForm({ name: "", type: "Fútbol 5", surface: "Sintético", pricePerHour: 0 });
        setIsFieldModalOpen(true);
    };

    const openEditFieldModal = (field: any) => {
        setFieldToEdit(field);
        setFieldForm({ name: field.name, type: field.type, surface: field.surface || "Sintético", pricePerHour: field.pricePerHour });
        setIsFieldModalOpen(true);
    };

    if (isLoading || isLoadingVenues) {
        return (
            <div className="flex h-64 items-center justify-center">
                <Loader2 className="w-8 h-8 animate-spin text-accent" />
            </div>
        );
    }

    const planDetails = currentUser?.planDetails;

    const maxVenues = planDetails?.limitVenues ?? ((plan === "free_trial" || plan === "basic") ? 1 : (plan === "pro" ? 2 : 10));

    // Field Limits
    let maxFields = planDetails?.limitFields ?? 9999;
    if (!planDetails) {
        if (plan === "free_trial") maxFields = 2;
        if (plan === "basic") maxFields = 5;
        if (plan === "pro") maxFields = 200;
    }

    const canCreateVenue = myVenues.length < maxVenues;
    const canCreateField = fields.length < maxFields;

    return (
        <div className="max-w-6xl mx-auto space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">Recintos y Canchas</h1>
                    <p className="text-slate-500 dark:text-slate-400 mt-1">Administra tus sedes deportivas y tarifas.</p>
                </div>

                <div className="flex flex-wrap items-center gap-3">

                    <button
                        onClick={() => {
                            if (!canCreateVenue) {
                                setUpgradeMessage(`solo permite un máximo de ${maxVenues} sede(s). ¡Mejora tu plan para añadir más sedes!`);
                                setIsUpgradeModalOpen(true);
                                return;
                            }
                            setVenueForm({ name: "", address: "" });
                            setIsVenueModalOpen(true);
                        }}
                        className={`flex items-center gap-2 px-4 py-2 rounded-xl font-medium transition-colors shadow-sm dark:shadow-none ${canCreateVenue ? "bg-white dark:bg-white/5 hover:bg-slate-50 dark:hover:bg-white/10 text-slate-900 dark:text-white border border-slate-200 dark:border-transparent" : "bg-slate-50 dark:bg-white/5 text-slate-400 dark:text-white/30 cursor-not-allowed border border-slate-200 dark:border-white/5"}`}
                    >
                        {canCreateVenue ? <Plus className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                        Nueva Sede
                    </button>

                    {myVenue && (
                        <button
                            onClick={() => {
                                if (!canCreateField) {
                                    setUpgradeMessage(`solo permite un máximo de ${maxFields} canchas por sede. ¡Cámbiate a PRO para canchas ilimitadas!`);
                                    setIsUpgradeModalOpen(true);
                                    return;
                                }
                                openCreateFieldModal();
                            }}
                            className={`flex items-center gap-2 px-4 py-2 rounded-xl font-medium transition-colors shadow-sm dark:shadow-none ${canCreateField ? "bg-accent hover:bg-accent/90 text-slate-950" : "bg-slate-50 dark:bg-white/5 text-slate-400 dark:text-white/30 cursor-not-allowed border border-slate-200 dark:border-white/5"}`}
                        >
                            {canCreateField ? <Plus className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                            Nueva Cancha
                        </button>
                    )}
                </div>
            </div>

            {!myVenue && !isVenueModalOpen && (
                <div className="bg-white dark:bg-slate-950/50 backdrop-blur-xl rounded-2xl p-8 text-center border border-slate-200 dark:border-white/5 shadow-sm dark:shadow-none space-y-4">
                    <div className="w-16 h-16 bg-accent/10 dark:bg-accent/20 rounded-full flex items-center justify-center mx-auto mb-4">
                        <MapPin className="w-8 h-8 text-accent" />
                    </div>
                    <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Primero crea tu Recinto/Sede</h2>
                    <p className="text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                        Para poder agregar canchas, necesitas configurar los datos principales de tu complejo deportivo.
                    </p>
                    <button
                        onClick={() => setIsVenueModalOpen(true)}
                        className="bg-accent text-slate-950 px-6 py-2.5 rounded-xl font-medium hover:bg-accent/90 transition-colors inline-block mt-4"
                    >
                        Comenzar
                    </button>
                </div>
            )}

            {myVenue && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-8">
                    {fields.length === 0 ? (
                        <div className="col-span-full py-12 text-center border-2 border-dashed border-slate-200 dark:border-white/10 rounded-2xl">
                            <p className="text-slate-500 dark:text-slate-400">Aún no hay canchas creadas.</p>
                        </div>
                    ) : (
                        fields.map(field => (
                            <FieldCard
                                key={field.id}
                                field={field}
                                onEdit={() => openEditFieldModal(field)}
                                onDelete={() => setFieldToDelete(field)}
                            />
                        ))
                    )}
                </div>
            )}

            {/* Venue Creation Premium Modal */}
            {isVenueModalOpen && (
                <VenueFormModal
                    form={venueForm}
                    setForm={setVenueForm}
                    isFirstVenue={myVenues.length === 0}
                    isSubmitting={isSubmitting}
                    onSubmit={handleCreateVenue}
                    onClose={() => setIsVenueModalOpen(false)}
                />
            )}

            {/* Field Modal Premium Split View */}
            {isFieldModalOpen && (
                <FieldFormModal
                    form={fieldForm}
                    setForm={setFieldForm}
                    isEditing={!!fieldToEdit}
                    isSubmitting={isSubmitting}
                    saveError={saveError}
                    canSetAdvancedPricing={Boolean(
                        plan === "pro" ||
                            plan === "enterprise" ||
                            featureOverrides?.canSetAdvancedPricing ||
                            planPermissions?.canSetAdvancedPricing,
                    )}
                    onSubmit={handleSaveField}
                    onClose={() => setIsFieldModalOpen(false)}
                />
            )}

            <Toaster theme="dark" position="top-center" richColors />
            <ConfirmModal
                isOpen={!!fieldToDelete}
                onClose={() => setFieldToDelete(null)}
                onConfirm={handleDeleteField}
                title="¿Eliminar cancha?"
                message={`Estás a punto de eliminar "${fieldToDelete?.name}". Esta acción no se puede deshacer y podría afectar el historial de reservas.`}
                confirmText="Sí, eliminar"
                cancelText="Cancelar"
                type="danger"
            />

            {/* Premium Upgrade Modal */}
            <UpgradeModal
                isOpen={isUpgradeModalOpen}
                onClose={() => setIsUpgradeModalOpen(false)}
                planName={plan}
                description={upgradeMessage}
            />
        </div>
    );
}
