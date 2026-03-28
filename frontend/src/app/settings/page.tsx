"use client";

import { useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import { useAuth } from "@/contexts/AuthContext";
import api, { API_BASE_URL, getApiErrorMessage } from "@/lib/api";
import { useProtectedPage } from "@/lib/useProtectedPage";

interface HealthStatus {
  status: string;
  services: Record<string, boolean | string>;
}

export default function SettingsPage() {
  const { user } = useProtectedPage();
  const auth = useAuth();
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) return;
    api
      .get<HealthStatus>("/health")
      .then((response) => setHealth(response.data))
      .catch((requestError) => {
        setError(getApiErrorMessage(requestError, "Unable to load system health."));
      });
  }, [user]);

  return (
    <AppShell active="settings">
      <div className="p-6 lg:p-12 max-w-[1500px] mx-auto min-h-screen">
        
        <div className="mb-12">
          <span className="text-tertiary font-headline uppercase tracking-[0.4em] text-xs font-bold mb-2 block">System Configuration</span>
          <h1 className="text-5xl font-headline font-extrabold tracking-tighter text-white">Security & Environment</h1>
          <p className="mt-4 text-on-surface-variant text-lg font-light max-w-3xl">
            This administration panel shows the active tenant, current API target, and localized backend service health. Ensure the Full-Stack neural link is maintained.
          </p>
        </div>

        {error ? (
          <div className="mb-8 rounded-[2rem] border border-error/30 bg-error/10 px-6 py-4 text-error font-headline z-10 relative">
             <span className="material-symbols-outlined align-middle mr-2">error</span> {error}
          </div>
        ) : null}

        <section className="grid gap-8 md:grid-cols-2 xl:grid-cols-3 mb-8">
          {/* Active User Setting Card */}
          <div className="clay-card rounded-[2.5rem] p-8 border border-white/5 relative overflow-hidden group hover:-translate-y-1 transition-transform duration-500">
            <div className="absolute top-0 right-0 p-6 opacity-10 group-hover:opacity-20 transition-opacity">
              <span className="material-symbols-outlined text-8xl text-primary">badge</span>
            </div>
            <div className="flex items-center gap-4 mb-8">
              <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                 <span className="material-symbols-outlined">person</span>
              </div>
              <div className="text-xs uppercase tracking-[0.25em] text-outline font-bold">Active User</div>
            </div>
            
            <div className="relative z-10">
               <div className="text-3xl font-black text-white tracking-tight mb-2">{auth.user?.name || "Unknown Identity"}</div>
               <div className="text-sm text-on-surface-variant mb-6 font-mono p-2 bg-black/30 rounded inline-block border border-white/5">{auth.user?.email || "No Email"}</div>
               
               <div className="rounded-xl border border-primary/20 bg-primary/5 px-5 py-4 flex justify-between items-center backdrop-blur">
                  <span className="text-xs uppercase tracking-widest text-outline-variant font-bold">Clearance Role</span>
                  <span className="text-sm font-bold text-primary uppercase tracking-widest">{auth.user?.role || "GUEST"}</span>
               </div>
            </div>
          </div>

          {/* Institution Tenant Card */}
          <div className="clay-card rounded-[2.5rem] p-8 border border-white/5 relative overflow-hidden group hover:-translate-y-1 transition-transform duration-500">
            <div className="absolute top-0 right-0 p-6 opacity-10 group-hover:opacity-20 transition-opacity">
              <span className="material-symbols-outlined text-8xl text-tertiary">domain</span>
            </div>
            <div className="flex items-center gap-4 mb-8">
              <div className="w-12 h-12 rounded-full bg-tertiary/10 flex items-center justify-center text-tertiary border border-tertiary/20">
                 <span className="material-symbols-outlined">account_balance</span>
              </div>
              <div className="text-xs uppercase tracking-[0.25em] text-outline font-bold">Institution Node</div>
            </div>
            
            <div className="relative z-10">
               <div className="text-3xl font-black text-white tracking-tight mb-2 truncate" title={auth.user?.institution}>{auth.user?.institution || "Unassigned"}</div>
               
               <div className="mt-8 rounded-xl border border-white/10 bg-black/40 p-5 backdrop-blur">
                  <div className="text-[10px] uppercase tracking-widest text-outline-variant font-bold mb-2">Tenant Hash / ID</div>
                  <div className="text-sm font-mono text-tertiary truncate">{auth.user?.institution_id || "null"}</div>
               </div>
            </div>
          </div>

          {/* Frontend Target API Card */}
          <div className="clay-card rounded-[2.5rem] p-8 border border-white/5 relative overflow-hidden group hover:-translate-y-1 transition-transform duration-500">
            <div className="absolute top-0 right-0 p-6 opacity-5 group-hover:opacity-10 transition-opacity">
              <span className="material-symbols-outlined text-8xl">api</span>
            </div>
            <div className="flex items-center gap-4 mb-8">
              <div className="w-12 h-12 rounded-full bg-surface-container-low flex items-center justify-center border border-white/10">
                 <span className="material-symbols-outlined text-white">router</span>
              </div>
              <div className="text-xs uppercase tracking-[0.25em] text-outline font-bold">API Target</div>
            </div>
            
            <div className="relative z-10">
               <div className="mt-4 text-xl font-mono text-white bg-black/50 p-4 rounded-xl border border-white/10 truncate" title={API_BASE_URL}>
                  {API_BASE_URL}
               </div>
               <div className="mt-6 text-sm text-on-surface-variant flex items-start gap-3">
                  <span className="material-symbols-outlined text-primary text-xl">info</span>
                  <p className="font-light text-slate-300">Ensure this route strictly correlates with your backend local execution environment to maintain neural sync.</p>
               </div>
            </div>
          </div>
        </section>

        {/* Backend Service Health Monitor */}
        <section className="clay-card rounded-[3rem] p-8 md:p-12 border border-white/5 shadow-2xl relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent pointer-events-none"></div>
          
          <div className="flex items-center justify-between mb-10 relative z-10 border-b border-white/5 pb-6">
            <h2 className="text-2xl font-headline font-bold text-white flex items-center gap-4">
              <span className="material-symbols-outlined text-primary animate-pulse">monitor_heart</span>
              Distributed Service Health
            </h2>
            <div className="px-4 py-2 bg-black/40 rounded-full border border-white/10 text-xs font-mono font-bold tracking-widest flex items-center gap-3">
               STATUS: 
               <span className={health?.status === "ok" ? "text-green-400 drop-shadow-[0_0_5px_rgba(74,222,128,0.5)]" : "text-error"}>
                 {health ? health.status.toUpperCase() : "AWAITING..."}
               </span>
            </div>
          </div>

          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 relative z-10">
            {Object.entries(health?.services || {}).map(([name, value], idx) => {
              const ok = value === true || value === "ok" || typeof value === "string";
              return (
                <div key={name} className="bg-surface-container-lowest/80 backdrop-blur-md rounded-2xl border border-white/5 p-6 hover:bg-white/5 transition-colors group">
                  <div className="flex justify-between items-start mb-4">
                     <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-outline-variant group-hover:text-white transition-colors">
                       {name.replaceAll("_", " ")}
                     </div>
                     <span className={`material-symbols-outlined text-sm ${ok ? 'text-primary' : 'text-error'}`}>
                        {ok ? 'check_circle' : 'cancel'}
                     </span>
                  </div>
                  <div className={`text-xl font-mono tracking-wider truncate drop-shadow-md ${ok ? "text-primary" : "text-error"}`}>
                    {String(value).toUpperCase()}
                  </div>
                </div>
              );
            })}
            
            {!health && (
               <div className="col-span-full py-12 text-center flex flex-col items-center">
                  <span className="material-symbols-outlined text-4xl text-outline-variant animate-spin mb-4">refresh</span>
                  <p className="text-sm font-mono text-outline-variant">Probing backend microservices...</p>
               </div>
            )}
          </div>
        </section>

      </div>
    </AppShell>
  );
}
