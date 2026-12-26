const getInitials = (name: string) =>
    name.trim().split(" ").slice(0, 2).map((w) => w[0]).join("").toUpperCase();

const AVATAR_COLORS = [
    "from-violet-500 to-purple-700",
    "from-sky-500 to-blue-700",
    "from-emerald-500 to-teal-700",
    "from-orange-500 to-rose-700",
    "from-pink-500 to-fuchsia-700",
    "from-amber-500 to-orange-700",
];

const avatarColor = (name: string) =>
    AVATAR_COLORS[(name.charCodeAt(0) || 0) % AVATAR_COLORS.length];

export const ClientAvatar = ({ name, size = "lg" }: { name: string; size?: "sm" | "lg" }) => {
    const sz = size === "lg" ? "w-16 h-16 text-xl" : "w-10 h-10 text-sm";
    return (
        <div className={`${sz} rounded-2xl bg-gradient-to-br ${avatarColor(name)} flex items-center justify-center font-black text-white flex-shrink-0 shadow-lg`}>
            {getInitials(name)}
        </div>
    );
};
