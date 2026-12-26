export const formatDateStr = (isoString: string) => {
    return new Date(isoString).toLocaleDateString("es-ES", {
        weekday: "short",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
};

export const getStatusColor = (status: string) => {
    switch (status) {
        case "CONFIRMED":
            return "bg-emerald-500/20 text-emerald-400 border-emerald-500/20";
        case "PENDING":
            return "bg-amber-500/20 text-amber-400 border-amber-500/20";
        case "CANCELLED":
            return "bg-red-500/20 text-red-400 border-red-500/20";
        default:
            return "bg-slate-500/20 text-slate-400 border-slate-500/20";
    }
};
