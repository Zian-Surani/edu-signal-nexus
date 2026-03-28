"use client";

import { useEffect, useRef, useState } from "react";
import AppShell from "@/components/AppShell";
import api, { getApiErrorMessage } from "@/lib/api";
import { useProtectedPage } from "@/lib/useProtectedPage";

interface PipelineStatus {
  dataset_name: string;
  row_count: number;
  steps: Array<{ id: string; label: string; status: string; progress: number }>;
  validation: Array<{ label: string; ok: boolean; detail: string }>;
  logs: Array<{ level: string; msg: string }>;
  jobs: Array<{ id: string; source_name: string; job_type: string; status: string; stage: string; progress: number }>;
  stats?: {
    active_sources?: number;
    snapshots?: number;
    faculty_profiles?: number;
    departments?: number;
    risk_nodes?: number;
    last_refresh?: string | null;
  };
}

interface HealthStatus {
  status: string;
  services: Record<string, boolean | string>;
}

interface IntelligenceCheck {
  label: string;
  value: string;
  status: "good" | "watch" | "critical" | "stable";
  detail: string;
}

interface IntelligenceStatus {
  data_quality: {
    score: number;
    checks: IntelligenceCheck[];
  };
  model_quality: {
    confidence: number;
    uncertainty: number;
    provider: string;
    checks: IntelligenceCheck[];
  };
  fairness: {
    summary: string;
    checks: IntelligenceCheck[];
  };
  anomalies: Array<{
    title: string;
    detail: string;
    severity: "critical" | "watch" | "opportunity" | "stable";
    metric: string;
  }>;
}

export default function AuditPage() {
  const { user } = useProtectedPage();
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [pipeline, setPipeline] = useState<PipelineStatus | null>(null);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [intelligence, setIntelligence] = useState<IntelligenceStatus | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  async function refresh() {
    const [pipelineResponse, healthResponse, intelligenceResponse] = await Promise.all([
      api.get<PipelineStatus>("/pipeline/status"),
      api.get<HealthStatus>("/health"),
      api.get<IntelligenceStatus>("/analytics/intelligence"),
    ]);
    setPipeline(pipelineResponse.data);
    setHealth(healthResponse.data);
    setIntelligence(intelligenceResponse.data);
  }

  useEffect(() => {
    if (!user) return;
    refresh()
      .catch((requestError) => setError(getApiErrorMessage(requestError, "Unable to load audit engine status.")))
      .finally(() => setLoading(false));
  }, [user]);

  async function triggerAction(action: string, request: () => Promise<unknown>) {
    setBusyAction(action);
    setError("");
    setMessage("");
    try {
      await request();
      await refresh();
      setMessage(`${action} completed successfully.`);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, `Unable to run ${action}.`));
    } finally {
      setBusyAction("");
    }
  }

  async function handleFileUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append("file", file);
    await triggerAction("Dataset upload", () =>
      api.post("/pipeline/upload", formData, { headers: { "Content-Type": "multipart/form-data" } }),
    );
    event.target.value = "";
  }

  const overallProgress = pipeline?.steps?.length 
    ? pipeline.steps.reduce((acc, s) => acc + s.progress, 0) / pipeline.steps.length 
    : 0;
  const checkStyles: Record<string, string> = {
    good: "text-primary border-primary/20 bg-primary/10",
    watch: "text-tertiary border-tertiary/20 bg-tertiary/10",
    critical: "text-error border-error/20 bg-error/10",
    stable: "text-slate-200 border-white/10 bg-white/5",
  };

  return (
    <AppShell active="audit">
      <div className="p-6 lg:p-12 max-w-[1700px] mx-auto min-h-screen">
        
        {/* Header Actions */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-12">
          <div>
             <span className="text-secondary font-headline uppercase tracking-[0.4em] text-xs font-bold mb-2 block">Admin Controls</span>
             <h1 className="text-5xl font-headline font-extrabold tracking-tighter text-on-surface">Neural Audit Engine</h1>
          </div>
          <div className="flex flex-wrap gap-3">
            <button onClick={() => fileInputRef.current?.click()} disabled={loading} className="px-6 py-3 rounded-full bg-gradient-to-r from-primary to-primary-container text-on-primary-fixed shadow-[0_0_15px_rgba(173,198,255,0.3)] font-bold text-xs uppercase tracking-widest hover:scale-[0.98] transition-transform disabled:opacity-50">
              Ingest Data
            </button>
            <button onClick={() => triggerAction("Bootstrap", () => api.post("/admin/bootstrap"))} disabled={loading || busyAction === "Bootstrap"} className="px-6 py-3 border border-white/20 rounded-full font-bold text-xs uppercase tracking-widest hover:bg-white/5 transition-colors disabled:opacity-50 text-white">
              Bootstrap
            </button>
            <button onClick={() => triggerAction("Retrain models", () => api.post("/admin/retrain-models"))} disabled={loading || busyAction === "Retrain models"} className="px-6 py-3 border border-white/20 rounded-full font-bold text-xs uppercase tracking-widest hover:bg-white/5 transition-colors disabled:opacity-50 text-white">
              Retrain
            </button>
            <button onClick={() => triggerAction("Rebuild vector index", () => api.post("/admin/rebuild-vector-index"))} disabled={loading || busyAction === "Rebuild vector index"} className="px-6 py-3 border border-white/20 rounded-full font-bold text-xs uppercase tracking-widest hover:bg-white/5 transition-colors disabled:opacity-50 text-white">
              Rebuild Vectors
            </button>
          </div>
          <input ref={fileInputRef} type="file" accept=".csv" onChange={handleFileUpload} className="hidden" />
        </div>

        {error ? (
          <div className="mb-8 rounded-2xl border border-error/30 bg-error/10 px-6 py-4 text-error text-sm font-bold tracking-wide">
            {error}
          </div>
        ) : null}
        {message ? (
          <div className="mb-8 rounded-2xl border border-primary/30 bg-primary/10 px-6 py-4 text-primary text-sm font-bold tracking-wide">
            {message}
          </div>
        ) : null}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* Central Neural Audit Visualizer */}
          <section className="col-span-1 lg:col-span-8 flex flex-col gap-8">
            <div className="relative h-[450px] w-full bg-[#0a0f18] rounded-2xl overflow-hidden group border border-white/5 intelligence-pulse shadow-[0_0_40px_rgba(75,142,255,0.05)]">
              <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-[#131313] z-10"></div>
              
              {/* 3D Particle Visualizer Built with HTML/CSS */}
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-0 mix-blend-screen opacity-60">
                <div className="relative w-[500px] h-[500px]">
                  <div className="absolute inset-0 m-auto w-40 h-40 bg-primary-container/30 rounded-full blur-[80px]"></div>
                  <div className="absolute inset-0 m-auto w-20 h-20 bg-tertiary/40 rounded-full blur-[60px]"></div>
                  <div className="absolute inset-0 border border-primary/10 rounded-full scale-110 opacity-30 animate-[spin_60s_linear_infinite]"></div>
                  <div className="absolute inset-0 border border-tertiary/10 rounded-full scale-[1.3] opacity-20 animate-[spin_40s_linear_infinite_reverse]"></div>
                  <div className="absolute top-[10%] left-1/2 -translate-x-1/2 w-2 h-2 bg-primary rounded-full shadow-[0_0_15px_#adc6ff] animate-pulse"></div>
                  <div className="absolute bottom-[10%] left-1/2 -translate-x-1/2 w-2 h-2 bg-tertiary rounded-full shadow-[0_0_15px_#dcb8ff]"></div>
                  <div className="absolute left-[10%] top-1/2 -translate-y-1/2 w-2 h-2 bg-primary rounded-full shadow-[0_0_15px_#adc6ff]"></div>
                  <div className="absolute right-[10%] top-1/2 -translate-y-1/2 w-2 h-2 bg-tertiary rounded-full shadow-[0_0_15px_#dcb8ff]"></div>
                </div>
              </div>

              <div className="absolute top-8 left-8 z-20">
                <h2 className="text-4xl font-headline font-black tracking-tighter text-white drop-shadow-lg">Data Pipeline</h2>
                <p className="text-primary-fixed-dim text-sm font-bold tracking-widest uppercase mt-2 drop-shadow">
                  Active Sync Loop: {overallProgress.toFixed(1)}%
                </p>
                <div className="mt-2 text-[10px] font-mono uppercase bg-black/40 px-3 py-1 rounded inline-block text-white/50 backdrop-blur">
                   Dataset: {pipeline?.dataset_name || "None"}
                </div>
              </div>

              <div className="absolute bottom-8 right-8 z-20 grid grid-cols-2 gap-4">
                <div className="px-6 py-4 bg-black/40 backdrop-blur-xl rounded-xl border border-white/5">
                  <p className="text-[10px] text-slate-500 uppercase tracking-widest font-bold">Total Processed</p>
                  <p className="text-2xl font-headline font-bold text-primary drop-shadow-[0_0_5px_rgba(75,142,255,0.4)]">
                    {pipeline?.row_count ?? 0}<span className="text-xs text-slate-400 font-normal ml-1">rows</span>
                  </p>
                </div>
                <div className="px-6 py-4 bg-black/40 backdrop-blur-xl rounded-xl border border-white/5">
                  <p className="text-[10px] text-slate-500 uppercase tracking-widest font-bold">Active Sources</p>
                  <p className="text-2xl font-headline font-bold text-tertiary drop-shadow-[0_0_5px_rgba(220,184,255,0.4)]">
                    {pipeline?.stats?.active_sources ?? 0}
                  </p>
                </div>
                <div className="px-6 py-4 bg-black/40 backdrop-blur-xl rounded-xl border border-white/5">
                  <p className="text-[10px] text-slate-500 uppercase tracking-widest font-bold">Snapshots</p>
                  <p className="text-2xl font-headline font-bold text-white">
                    {pipeline?.stats?.snapshots ?? 0}
                  </p>
                </div>
                <div className="px-6 py-4 bg-black/40 backdrop-blur-xl rounded-xl border border-white/5">
                  <p className="text-[10px] text-slate-500 uppercase tracking-widest font-bold">Faculty Profiles</p>
                  <p className="text-2xl font-headline font-bold text-primary-fixed-dim">
                    {pipeline?.stats?.faculty_profiles ?? 0}
                  </p>
                </div>
              </div>
            </div>

            {/* Vertical Timeline of Audit Events */}
            <div className="bg-surface-container-low/50 backdrop-blur-lg rounded-2xl p-8 border border-white/5">
              <div className="flex justify-between items-center mb-10">
                <h3 className="font-headline text-xl font-bold tracking-tight uppercase text-white/90">Execution Timeline</h3>
                <span className="text-[10px] text-primary/70 font-bold uppercase tracking-widest animate-pulse">Live Feed Logging</span>
              </div>
              <div className="space-y-0 relative min-h-[300px]">
                <div className="absolute left-[11px] top-2 bottom-2 w-0.5 bg-white/5"></div>
                
                {(pipeline?.logs || []).length > 0 ? (
                  (pipeline?.logs || []).slice(-8).reverse().map((log, index) => {
                    const isError = log.level === "ERROR";
                    const colorClass = isError ? "text-error border-error bg-error" : "text-primary border-primary bg-primary";
                    const colorTextClass = isError ? "text-error" : "text-primary";
                    
                    return (
                      <div key={`${log.msg}-${index}`} className="relative pl-10 pb-8 group">
                        <div className={`absolute left-0 top-1.5 w-6 h-6 rounded-full bg-surface-container-lowest border-2 ${colorClass.split(' ')[1]} flex items-center justify-center z-10 group-hover:scale-125 transition-transform shadow-[0_0_10px_rgba(255,255,255,0.05)]`}>
                          <div className={`w-2 h-2 ${colorClass.split(' ')[2]} rounded-full ${index === 0 ? "animate-ping" : ""}`}></div>
                        </div>
                        <div className="flex justify-between items-start pt-1">
                          <div className="flex-1 pr-6">
                            <h4 className={`${colorTextClass} font-bold font-mono text-xs uppercase tracking-widest mb-1`}>[{log.level}]</h4>
                            <p className="text-slate-300 text-sm leading-relaxed">{log.msg}</p>
                          </div>
                          <span className="text-[10px] font-bold text-slate-600 font-mono shrink-0 pt-1">EXECUTION ENGINE</span>
                        </div>
                      </div>
                    )
                  })
                ) : (
                  <div className="relative pl-10 text-sm font-mono text-outline-variant py-4 italic">No logs available in current execution loop.</div>
                )}
              </div>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
               {(pipeline?.validation || []).map((item) => (
                  <div key={item.label} className="clay-surface rounded-2xl p-6 border border-white/5 hover:bg-white/5 transition-colors">
                    <div className="flex items-start gap-4">
                      <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${item.ok ? 'bg-primary/10 text-primary' : 'bg-error/10 text-error'}`}>
                        <span className="material-symbols-outlined">{item.ok ? 'verified' : 'warning'}</span>
                      </div>
                      <div>
                        <h4 className="font-headline font-bold text-sm tracking-wide">{item.label}</h4>
                        <p className="text-xs text-slate-500 mt-1 line-clamp-2">{item.detail}</p>
                      </div>
                    </div>
                    <div className="mt-4 pt-4 border-t border-white/5 flex gap-2">
                       <span className={`px-2 py-1 bg-black/40 rounded text-[9px] font-bold uppercase tracking-widest ${item.ok ? 'text-primary' : 'text-error'}`}>
                         {item.ok ? "Passed" : "Needs Attention"}
                       </span>
                    </div>
                  </div>
               ))}
            </div>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              <div className="clay-surface rounded-2xl border border-white/5 p-6">
                <div className="mb-5 flex items-center justify-between">
                  <div>
                    <h3 className="font-headline text-lg font-bold tracking-tight">Data Quality</h3>
                    <p className="mt-1 text-[10px] font-bold uppercase tracking-widest text-outline-variant">Corpus readiness for analytics and retrieval</p>
                  </div>
                  <span className="rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-primary">
                    Score {intelligence?.data_quality.score?.toFixed(1) ?? "--"}
                  </span>
                </div>
                <div className="space-y-3">
                  {(intelligence?.data_quality.checks || []).map((check) => (
                    <div key={check.label} className="rounded-2xl bg-black/20 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-sm font-black text-white">{check.label}</div>
                          <p className="mt-2 text-sm leading-relaxed text-slate-300">{check.detail}</p>
                        </div>
                        <span className={`rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-widest ${checkStyles[check.status] || checkStyles.stable}`}>
                          {check.value}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="clay-surface rounded-2xl border border-white/5 p-6">
                <div className="mb-5 flex items-center justify-between">
                  <div>
                    <h3 className="font-headline text-lg font-bold tracking-tight">Model Quality</h3>
                    <p className="mt-1 text-[10px] font-bold uppercase tracking-widest text-outline-variant">Prediction confidence, retrieval readiness, and generation mode</p>
                  </div>
                  <span className="rounded-full border border-tertiary/20 bg-tertiary/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-tertiary">
                    {intelligence?.model_quality.confidence?.toFixed(1) ?? "--"}% conf
                  </span>
                </div>
                <div className="mb-4 rounded-2xl border border-white/5 bg-black/20 px-4 py-3">
                  <div className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">Uncertainty / provider</div>
                  <div className="mt-2 text-sm font-black text-white">
                    {intelligence?.model_quality.uncertainty?.toFixed(1) ?? "--"}% uncertainty · {intelligence?.model_quality.provider || "Unknown"}
                  </div>
                </div>
                <div className="space-y-3">
                  {(intelligence?.model_quality.checks || []).map((check) => (
                    <div key={check.label} className="rounded-2xl bg-black/20 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-sm font-black text-white">{check.label}</div>
                          <p className="mt-2 text-sm leading-relaxed text-slate-300">{check.detail}</p>
                        </div>
                        <span className={`rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-widest ${checkStyles[check.status] || checkStyles.stable}`}>
                          {check.value}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

          </section>

          {/* Side Panel: Node Health & Metrics */}
          <aside className="col-span-1 lg:col-span-4 space-y-8">
            
            {/* Node Health Metrics */}
            <div className="bg-surface-container-low/80 backdrop-blur-lg rounded-2xl p-8 border border-white/5">
              <h3 className="font-headline text-xs uppercase tracking-widest font-bold text-outline-variant mb-6 text-center">Service Health Matrix</h3>
              <div className="mb-6 rounded-2xl border border-white/5 bg-black/20 px-4 py-3 text-center">
                <div className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">Last Analytics Refresh</div>
                <div className="mt-2 text-sm font-black text-white">
                  {pipeline?.stats?.last_refresh ? new Date(pipeline.stats.last_refresh).toLocaleString() : "Pending"}
                </div>
              </div>
              <div className="space-y-6">
                {Object.entries(health?.services || {}).map(([name, value], idx) => {
                  const isOk = value === true || value === "ok" || typeof value === "string";
                  const pct = isOk ? 100 : 0;
                  const colors = ["bg-primary", "bg-tertiary", "bg-blue-300", "bg-purple-300"];
                  const color = isOk ? colors[idx % colors.length] : "bg-error";
                  
                  return (
                    <div key={name}>
                      <div className="flex justify-between mb-2">
                        <span className="text-xs font-semibold text-slate-300 capitalize">{name.replaceAll("_", " ")}</span>
                        <span className={`text-xs font-bold font-mono tracking-widest ${isOk ? 'text-green-400' : 'text-error'}`}>
                          {String(value).toUpperCase()}
                        </span>
                      </div>
                      <div className="h-1 w-full bg-black/50 rounded-full overflow-hidden border border-white/5">
                        <div className={`h-full ${color} rounded-full`} style={{ width: `${pct}%` }}></div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Processing Pipeline Stages */}
            <div className="bg-surface-container-low/80 backdrop-blur-lg rounded-2xl p-8 border border-white/5">
              <h3 className="font-headline text-xs uppercase tracking-widest font-bold text-outline-variant mb-8 text-center">Pipeline Stages</h3>
              <div className="space-y-5">
                 {(pipeline?.steps || []).map((step) => (
                    <div key={step.id} className="relative">
                      <div className="flex justify-between mb-2 items-end">
                        <span className="text-sm font-bold text-white tracking-wide">{step.label}</span>
                        <span className="text-[10px] font-mono font-bold text-primary bg-primary/10 px-2 py-0.5 rounded uppercase tracking-widest">
                          {step.status}
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-black/60 rounded-full overflow-hidden border border-white/5 shadow-inner">
                        <div className="h-full bg-gradient-to-r from-primary to-primary-container rounded-full relative" style={{ width: `${step.progress}%` }}>
                           <div className="absolute top-0 right-0 bottom-0 w-8 bg-white/30 blur-[2px] animate-[pulse_2s_infinite]"></div>
                        </div>
                      </div>
                      <div className="text-right mt-1 text-[9px] font-mono text-outline-variant">{Math.round(step.progress)}%</div>
                    </div>
                 ))}
                 {(pipeline?.steps || []).length === 0 && (
                    <div className="text-center py-6 text-sm text-outline-variant font-mono">No pipeline stages active.</div>
                 )}
              </div>
            </div>

            {/* Active Jobs Tracking */}
            <div className="bg-surface-container-low/80 backdrop-blur-lg rounded-2xl p-8 border border-white/5">
               <h3 className="font-headline text-xs uppercase tracking-widest font-bold text-outline-variant mb-6 text-center">Engine Processes</h3>
               <div className="space-y-4 max-h-[400px] overflow-y-auto custom-scrollbar pr-2">
                 {(pipeline?.jobs || []).map((job) => (
                    <div key={job.id} className="bg-black/30 rounded-xl p-4 border border-white/5 hover:border-white/10 transition-colors">
                      <div className="flex justify-between items-start mb-2">
                         <h4 className="font-bold text-xs uppercase tracking-wider text-white truncate max-w-[150px]">{job.job_type}</h4>
                         <span className="text-[9px] font-mono text-tertiary uppercase tracking-widest">{job.status}</span>
                      </div>
                      <p className="text-[10px] text-slate-400 mb-3 truncate" title={job.source_name}>{job.source_name}</p>
                      
                      <div className="flex items-center gap-3">
                         <div className="flex-1 h-1 bg-black rounded-full overflow-hidden">
                            <div className="h-full bg-tertiary" style={{ width: `${job.progress}%` }}></div>
                         </div>
                         <span className="text-[9px] font-mono text-slate-500">{Math.round(job.progress)}%</span>
                      </div>
                      <p className="text-[9px] mt-2 text-right text-outline-variant uppercase tracking-widest truncate">{job.stage}</p>
                    </div>
                 ))}
                 {(pipeline?.jobs || []).length === 0 && (
                    <div className="text-center py-6 text-sm text-outline-variant font-mono">Idle</div>
                 )}
               </div>
            </div>

            <div className="bg-surface-container-low/80 backdrop-blur-lg rounded-2xl p-8 border border-white/5">
              <h3 className="font-headline text-xs uppercase tracking-widest font-bold text-outline-variant mb-6 text-center">Bias & Anomaly Watch</h3>
              <div className="rounded-2xl border border-white/5 bg-black/20 p-4">
                <div className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">Fairness summary</div>
                <p className="mt-3 text-sm leading-relaxed text-slate-300">
                  {intelligence?.fairness.summary || "Fairness checks will appear after department analytics refresh."}
                </p>
              </div>
              <div className="mt-4 space-y-3">
                {(intelligence?.fairness.checks || []).map((check) => (
                  <div key={check.label} className="rounded-2xl border border-white/5 bg-white/5 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm font-black text-white">{check.label}</span>
                      <span className={`rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-widest ${checkStyles[check.status] || checkStyles.stable}`}>
                        {check.value}
                      </span>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-slate-300">{check.detail}</p>
                  </div>
                ))}
              </div>
              <div className="mt-4 space-y-3">
                {(intelligence?.anomalies || []).map((item) => (
                  <div key={`${item.title}-${item.metric}`} className="rounded-2xl border border-white/5 bg-white/5 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm font-black text-white">{item.title}</span>
                      <span className={`rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-widest ${checkStyles[item.severity] || checkStyles.stable}`}>
                        {item.metric}
                      </span>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-slate-300">{item.detail}</p>
                  </div>
                ))}
                {!intelligence?.anomalies?.length ? (
                  <div className="rounded-2xl border border-white/5 bg-white/5 px-4 py-6 text-center text-sm text-outline-variant">
                    No major anomalies detected in the latest cycle.
                  </div>
                ) : null}
              </div>
            </div>

          </aside>
        </div>
      </div>
    </AppShell>
  );
}
