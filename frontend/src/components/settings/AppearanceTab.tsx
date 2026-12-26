"use client";

interface AppearanceTabProps {
    theme: string | undefined;
    onChange: (theme: string) => void;
}

export function AppearanceTab({
    theme,
    onChange,
}: AppearanceTabProps) {
    return (
        <div className="bg-white dark:bg-slate-900/50 backdrop-blur-xl border border-slate-200 dark:border-white/10 rounded-3xl p-6 sm:p-8 shadow-sm">
            <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-6">Tema e Interfaz</h2>
            <p className="text-slate-500 dark:text-slate-400 mb-8">Personaliza cómo se ve tu entorno de trabajo. El modo oscuro ayuda a reducir la fatiga visual en la noche.</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <button
                    onClick={() => onChange("light")}
                    className={`relative flex flex-col items-center gap-4 p-4 rounded-2xl border-2 transition-all ${
                        theme === "light"
                            ? "border-accent bg-accent/5"
                            : "border-slate-200 dark:border-white/10 hover:border-accent/50"
                    }`}
                >
                    <div className="w-full h-32 bg-slate-100 rounded-xl border border-slate-200 shadow-sm flex flex-col p-2 gap-2">
                        <div className="w-full h-6 bg-white rounded-md shadow-sm border border-slate-100 flex items-center px-2">
                            <div className="w-2 h-2 rounded-full bg-slate-300" />
                        </div>
                        <div className="flex gap-2 flex-1">
                            <div className="w-1/3 h-full bg-white rounded-md border border-slate-100" />
                            <div className="w-2/3 h-full bg-white rounded-md border border-slate-100" />
                        </div>
                    </div>
                    <span className="font-medium text-slate-900 dark:text-white">Modo Claro</span>
                    {theme === "light" && <div className="absolute top-3 right-3 w-4 h-4 bg-accent rounded-full border-2 border-slate-200 dark:border-slate-900" />}
                </button>

                <button
                    onClick={() => onChange("dark")}
                    className={`relative flex flex-col items-center gap-4 p-4 rounded-2xl border-2 transition-all ${
                        theme === "dark"
                            ? "border-accent bg-accent/5"
                            : "border-slate-200 dark:border-white/10 hover:border-accent/50"
                    }`}
                >
                    <div className="w-full h-32 bg-slate-900 rounded-xl border border-slate-800 shadow-sm flex flex-col p-2 gap-2">
                        <div className="w-full h-6 bg-slate-950 rounded-md shadow-sm border border-slate-800 flex items-center px-2">
                            <div className="w-2 h-2 rounded-full bg-slate-700" />
                        </div>
                        <div className="flex gap-2 flex-1">
                            <div className="w-1/3 h-full bg-slate-950 rounded-md border border-slate-800" />
                            <div className="w-2/3 h-full bg-slate-950 rounded-md border border-slate-800" />
                        </div>
                    </div>
                    <span className="font-medium text-slate-900 dark:text-white">Modo Oscuro</span>
                    {theme === "dark" && <div className="absolute top-3 right-3 w-4 h-4 bg-accent rounded-full border-2 border-white dark:border-slate-900" />}
                </button>
            </div>
        </div>
    );
}
