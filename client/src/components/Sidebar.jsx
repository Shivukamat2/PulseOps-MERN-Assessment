import {
  Activity,
  LayoutDashboard,
  LifeBuoy,
  Radio,
  ShieldCheck,
} from "lucide-react";

export default function Sidebar({ active = "overview", onNavigate }) {
  return (
    <aside className="flex w-full shrink-0 flex-col bg-[#101b31] text-slate-300 md:fixed md:inset-y-0 md:left-0 md:w-[252px]">
      <div className="flex items-center gap-3 px-6 py-6">
        <div className="flex size-10 items-center justify-center rounded-xl bg-blue-500 text-white shadow-lg shadow-blue-950/30">
          <Activity size={21} strokeWidth={2.6} />
        </div>
        <div>
          <div className="text-lg font-bold tracking-tight text-white">
            pulse<span className="text-blue-400">ops</span>
          </div>
          <div className="text-[11px] font-medium tracking-wide text-slate-500">
            SERVICE RELIABILITY
          </div>
        </div>
      </div>

      <nav className="flex items-center gap-1 px-4 pb-3 md:block md:pt-5">
        <p className="hidden px-3 pb-3 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500 md:block">
          Workspace
        </p>
        <button
          type="button"
          onClick={() => onNavigate("overview")}
          className={`flex items-center gap-2 rounded-lg px-3 py-2.5 text-left text-xs font-medium transition md:w-full md:gap-3 md:text-sm ${
            active === "overview"
              ? "bg-blue-500/15 text-blue-300"
              : "text-slate-400 hover:bg-white/5 hover:text-white"
          }`}
        >
          <LayoutDashboard size={17} />
          Overview
        </button>
        <button
          type="button"
          onClick={() => onNavigate("monitoring")}
          className={`mt-0 flex items-center gap-2 rounded-lg px-3 py-2.5 text-left text-xs font-medium transition md:mt-1 md:w-full md:gap-3 md:text-sm ${
            active === "monitoring"
              ? "bg-blue-500/15 text-blue-300"
              : "text-slate-400 hover:bg-white/5 hover:text-white"
          }`}
        >
          <Radio size={17} />
          Monitoring
        </button>
      </nav>

      <div className="flex items-center gap-2 border-t border-white/10 px-4 py-3 md:mt-auto md:block md:border-0 md:px-4 md:pb-5">
        <div className="hidden rounded-xl border border-white/10 bg-white/[0.035] p-4 md:block">
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-200">
            <ShieldCheck size={16} className="text-emerald-400" />
            Local monitoring
          </div>
          <p className="text-xs leading-5 text-slate-500">
            Website health data is managed in this workspace.
          </p>
        </div>
        <div className="flex items-center gap-2 px-2 text-xs text-slate-500 md:mt-5">
          <LifeBuoy size={14} />
          PulseOps · Local demo
        </div>
      </div>
    </aside>
  );
}
