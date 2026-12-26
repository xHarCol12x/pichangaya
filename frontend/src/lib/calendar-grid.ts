export const START_HOUR = 0;
export const END_HOUR = 23;
export const hoursArr = Array.from({ length: END_HOUR - START_HOUR + 1 }, (_, i) => START_HOUR + i);

export const formatTime = (isoString: string) => {
    const d = new Date(isoString);
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
};

export const formatDateHeading = (date: Date) => {
    const options: Intl.DateTimeFormatOptions = { weekday: "long", year: "numeric", month: "long", day: "numeric" };
    const str = date.toLocaleDateString("es-ES", options);
    return str.charAt(0).toUpperCase() + str.slice(1);
};

export const getBookingStyle = (b: any) => {
    const start = new Date(b.startTime);
    const end = new Date(b.endTime);

    const startMinutes = start.getHours() * 60 + start.getMinutes() - START_HOUR * 60;
    const durationMinutes = (end.getTime() - start.getTime()) / 60000;

    const topPosition = (startMinutes / 60) * 80;
    const height = (durationMinutes / 60) * 80;

    let bgColor = "bg-[#cafd00]/10 border-[#cafd00]/20 text-[#cafd00] shadow-[inset_0_0_15px_rgba(202,253,0,0.05)]";
    if (b.status === "PENDING") bgColor = "bg-orange-500/10 border-orange-500/20 text-orange-400 shadow-[inset_0_0_15px_rgba(249,115,22,0.05)]";

    return {
        top: `${topPosition}px`,
        height: `${height}px`,
        position: "absolute" as const,
        left: "6px",
        right: "6px",
        zIndex: 10,
        className: `rounded-2xl border backdrop-blur-md p-3 text-[11px] overflow-hidden transition-all duration-300 hover:z-20 hover:shadow-[0_0_30px_rgba(0,0,0,0.5)] hover:scale-[1.02] hover:border-white/20 cursor-pointer group ${bgColor}`,
    };
};
