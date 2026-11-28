import React from "react";
import { Sun, Moon } from "lucide-react";
import { useI18n } from "../lib/i18n";
import { useTheme } from "../lib/theme";

// variant "icon": one round button (sidebar / headers).   variant "switch": Light | Dark pill like the language switch.
export default function ThemeToggle({ variant = "icon", className = "" }) {
  const { t } = useI18n();
  const { theme, setTheme, toggle } = useTheme();
  if (variant === "switch") return (
    <div className={`flex rounded-lg bg-slate-100 p-1 text-sm ${className}`} role="group" aria-label={t("theme")}>
      {[["light", Sun, "lightMode"], ["dark", Moon, "darkMode"]].map(([k, Icon, lab]) => (
        <button key={k} type="button" onClick={() => setTheme(k)} aria-pressed={theme === k}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1 font-medium transition ${theme === k ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>
          <Icon size={14} />{t(lab)}
        </button>
      ))}
    </div>
  );
  const next = theme === "dark" ? t("lightMode") : t("darkMode");
  return (
    <button type="button" onClick={toggle} title={next} aria-label={next}
      className={`flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-600 transition hover:bg-slate-200 ${className}`}>
      {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  );
}
