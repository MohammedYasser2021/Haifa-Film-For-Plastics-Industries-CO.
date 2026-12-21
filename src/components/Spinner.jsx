import React from "react";
import { useI18n } from "../lib/i18n";
import logo from "../assets/logo.png";
import { Gear, GearPair } from "./Gear";

// small spinning gear (used inside buttons and everywhere a spinner was used before)
export function Spinner({ size = 20, className = "" }) {
  return <Gear size={size} className={`gear-fast ${className}`} />;
}

export function PageLoader() {
  const { t } = useI18n();
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-24 text-slate-400">
      <GearPair size={96} className="text-sky-600" />
      <p className="text-sm">{t("loading")}</p>
    </div>
  );
}

export function ScreenLoader() {
  const { t } = useI18n();
  return (
    <div className="relative flex min-h-[100dvh] flex-col items-center justify-center gap-8 overflow-hidden brand-bg">
      <Gear size={460} teeth={16} className="gear-slow pointer-events-none absolute -start-32 -top-32 text-white/[0.04]" />
      <Gear size={380} teeth={14} className="gear-slow-rev pointer-events-none absolute -bottom-28 -end-24 text-white/[0.05]" />
      <div className="relative flex h-[220px] w-[220px] items-center justify-center">
        <div className="glow absolute inset-8 rounded-full bg-sky-400/25 blur-3xl" />
        {/* thin gold gear ring turning around the logo, with a clear gap */}
        <Gear size={220} teeth={24} ro={48} ri={43} hole={39} className="gear-slow absolute inset-0 text-amber-400/90" />
        <div className="relative flex h-[132px] w-[132px] items-center justify-center rounded-full bg-white shadow-xl">
          <img src={logo} alt="Haifa Film" className="h-[82px] w-auto object-contain" />
        </div>
      </div>
      <div className="flex flex-col items-center gap-3">
        <div className="h-1 w-40 overflow-hidden rounded-full bg-white/10"><div className="load-bar h-full w-1/3 rounded-full bg-gradient-to-r from-amber-400 to-sky-300" /></div>
        <p className="text-xs tracking-[0.25em] text-sky-100/70">{t("loading")}</p>
      </div>
    </div>
  );
}
