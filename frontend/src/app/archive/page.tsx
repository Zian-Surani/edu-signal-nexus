"use client";

import { useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import ReportMarkdown from "@/components/ReportMarkdown";
import api, { getApiErrorMessage } from "@/lib/api";
import { useProtectedPage } from "@/lib/useProtectedPage";

interface DatasetVersion {
  id: string;
  source_name: string;
  version_hash: string;
  record_count: number;
  status: string;
  fetched_at: string;
}

interface ReportArtifact {
  id: string;
  modules: string[];
  status: string;
  created_at: string;
  has_pdf: boolean;
  preview: string;
}

interface ReportResult {
  report_id: string;
  status: string;
  markdown: string;
  pdf_path: string | null;
  confidence: number;
}

const moduleOptions = ["kpi", "sentiment", "faculty", "risk", "dept", "copilot"];

export default function ArchivePage() {
  const { user } = useProtectedPage();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [datasets, setDatasets] = useState<DatasetVersion[]>([]);
  const [reports, setReports] = useState<ReportArtifact[]>([]);
  const [selectedModules, setSelectedModules] = useState<string[]>(["kpi", "risk", "sentiment"]);
  const [format, setFormat] = useState<"markdown" | "pdf">("markdown");
  const [generatedReport, setGeneratedReport] = useState<ReportResult | null>(null);

  async function refresh() {
    const [datasetResponse, reportResponse] = await Promise.all([
      api.get<DatasetVersion[]>("/admin/datasets"),
      api.get<ReportArtifact[]>("/report/history"),
    ]);
    setDatasets(datasetResponse.data);
    setReports(reportResponse.data);
  }

  useEffect(() => {
    if (!user) return;
    refresh()
      .catch((requestError) => setError(getApiErrorMessage(requestError, "Unable to load archive data.")))
      .finally(() => setLoading(false));
  }, [user]);

  async function generateReport() {
    setBusy(true);
    setError("");
    try {
      const response = await api.post<ReportResult>("/report/generate", {
        modules: selectedModules,
        format,
      });
      setGeneratedReport(response.data);
      await refresh();
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "Unable to generate the report."));
    } finally {
      setBusy(false);
    }
  }

  async function downloadPdf(reportId: string) {
    try {
      const response = await api.get(`/report/download/${reportId}`, { responseType: "blob" });
      const blobUrl = window.URL.createObjectURL(response.data);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = `${reportId}.pdf`;
      link.click();
      window.URL.revokeObjectURL(blobUrl);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "Unable to download the PDF report."));
    }
  }

  function toggleModule(moduleName: string) {
    setSelectedModules((current) =>
      current.includes(moduleName) ? current.filter((item) => item !== moduleName) : [...current, moduleName],
    );
  }

  // Visual helper
  const totalRows = datasets.reduce((acc, d) => acc + d.record_count, 0);

  return (
    <AppShell active="archive">
      <div className="p-6 md:p-12 max-w-[1600px] mx-auto min-h-screen">
        
        {/* Hero Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-8 mb-12">
          <div className="max-w-2xl">
            <span className="text-tertiary font-headline uppercase tracking-[0.4em] text-xs font-bold mb-4 block animate-pulse">Secured Storage Layer</span>
            <h1 className="text-5xl md:text-7xl font-headline font-extrabold tracking-tighter text-on-background leading-none">Institutional Archive.</h1>
          </div>
          <div className="text-left md:text-right">
            <p className="text-on-surface-variant text-sm uppercase tracking-widest font-bold">Active Node</p>
            <p className="text-primary text-xl font-mono">ARCH-8829-QX</p>
          </div>
        </div>

        {error ? (
          <div className="mb-8 rounded-[2rem] border border-error/30 bg-error/10 px-6 py-4 text-error font-headline z-10 relative">
             <span className="material-symbols-outlined align-middle mr-2">error</span> {error}
          </div>
        ) : null}

        {/* Deep Search Terminal / Report Gen Bar */}
        <div className="mb-12">
          <div className="bg-surface-container-low rounded-2xl p-1 intelligence-pulse transition-all duration-500 border border-white/5">
            <div className="flex flex-col md:flex-row items-start md:items-center gap-4 px-6 py-5">
              <span className="material-symbols-outlined text-tertiary mt-1 md:mt-0">terminal</span>
              <div className="flex-grow flex flex-wrap items-center gap-2 text-sm font-mono">
                <span className="text-tertiary">vault</span>
                <span className="text-on-surface">--mode</span>
                <span className="text-primary-fixed-dim">"generate"</span>
                
                <span className="text-on-surface ml-2">--modules</span>
                <div className="flex flex-wrap gap-2">
                  {moduleOptions.map((moduleName) => (
                    <button
                      key={moduleName}
                      onClick={() => toggleModule(moduleName)}
                      className={`rounded px-2 py-0.5 text-xs font-bold uppercase tracking-wider transition-colors ${
                        selectedModules.includes(moduleName)
                          ? "bg-primary text-on-primary"
                          : "border border-white/20 text-white/50 hover:text-white"
                      }`}
                    >
                      {moduleName}
                    </button>
                  ))}
                </div>

                <span className="text-on-surface ml-2">--format</span>
                <select
                  value={format}
                  onChange={(event) => setFormat(event.target.value as "markdown" | "pdf")}
                  className="bg-transparent text-secondary border-none focus:ring-0 p-0 text-xs font-bold uppercase tracking-widest"
                >
                  <option value="markdown">MDX</option>
                  <option value="pdf">PDF</option>
                </select>
                
                <span className="animate-pulse ml-1 inline-block w-2 h-5 bg-tertiary/50 align-middle"></span>
              </div>
              <button
                 onClick={generateReport}
                 disabled={busy || !selectedModules.length}
                 className="w-full md:w-auto mt-4 md:mt-0 px-6 py-2 bg-primary/20 hover:bg-primary/30 text-primary border border-primary/30 rounded-full font-bold uppercase tracking-[0.2em] text-[10px] transition-colors disabled:opacity-50"
              >
                {busy ? "EXECUTING..." : "RUN COMMAND"}
              </button>
            </div>
          </div>
        </div>

        {/* Generated Report Preview (if exists) */}
        {generatedReport ? (
          <div className="mb-12 clay-card rounded-[2rem] border border-primary/30 p-8 shadow-[0_0_30px_rgba(173,198,255,0.1)]">
             <div className="flex items-center justify-between mb-6">
                <h3 className="text-2xl font-headline font-bold text-white flex items-center gap-3">
                  <span className="material-symbols-outlined text-primary">task</span>
                  Latest Intelligence Report
                </h3>
                <div className="text-xs font-mono text-tertiary border border-tertiary/20 px-3 py-1 rounded-full uppercase tracking-widest bg-tertiary/10">
                   Confidence: {(generatedReport.confidence * 100).toFixed(1)}%
                </div>
             </div>
             <div className="mt-4 max-h-[400px] overflow-auto rounded-xl border border-white/5 bg-[#0a121d] p-6 custom-scrollbar">
                <ReportMarkdown content={generatedReport.markdown} />
             </div>
             {generatedReport.pdf_path && (
               <div className="mt-6 flex justify-end">
                  <button
                    onClick={() => downloadPdf(generatedReport.report_id)}
                    className="flex items-center gap-2 rounded-full bg-primary hover:bg-primary/90 text-on-primary px-6 py-3 text-xs font-bold uppercase tracking-[0.2em] transition-colors"
                  >
                    <span className="material-symbols-outlined text-sm">download</span> Download PDF
                  </button>
               </div>
             )}
          </div>
        ) : null}

        {/* Grid Layout: 2/3 Vault, 1/3 Stats */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
          {/* Archive Grid (The Vault) - Reports & Datasets */}
          <div className="lg:col-span-8 flex flex-col gap-12">
            
            <div>
              <h2 className="text-lg font-headline font-bold mb-6 flex items-center gap-3 text-on-surface uppercase tracking-[0.2em]">
                <span className="material-symbols-outlined text-primary">folder_managed</span> Report Vault
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {reports.map((report, idx) => (
                  <div key={report.id} className={`clay-surface rounded-2xl p-6 group hover:bg-white/5 transition-all duration-500 flex flex-col h-64 border border-white/5 ${idx === 0 ? 'border-tertiary/30 shadow-[0_0_15px_rgba(220,184,255,0.1)]' : ''}`}>
                    <div className="flex justify-between items-start mb-auto">
                      <div className={`w-12 h-12 rounded-full flex items-center justify-center transition-transform duration-500 group-hover:scale-110 ${idx === 0 ? 'bg-tertiary/10 text-tertiary' : 'bg-primary/10 text-primary'}`}>
                        <span className="material-symbols-outlined">description</span>
                      </div>
                      <span className={`text-[10px] font-mono px-3 py-1 rounded-full uppercase ${idx === 0 ? 'text-tertiary-container bg-tertiary-container/10' : 'text-primary bg-primary/10'}`}>
                        {report.status}
                      </span>
                    </div>
                    <div>
                      <h3 className="text-on-background font-headline text-lg font-bold mb-1 tracking-tight truncate">{report.id}</h3>
                      <div className="flex flex-wrap gap-4 mt-4">
                        <div className="flex flex-col">
                          <span className="text-[9px] uppercase tracking-widest text-slate-500">Modules</span>
                          <span className="text-xs font-mono text-on-surface-variant truncate w-32">{report.modules.join(", ")}</span>
                        </div>
                        <div className="flex flex-col">
                          <span className="text-[9px] uppercase tracking-widest text-slate-500">Audit Timestamp</span>
                          <span className="text-xs font-mono text-on-surface-variant">{new window.Date(report.created_at).toLocaleString()}</span>
                        </div>
                      </div>
                      {report.has_pdf && (
                         <div className="mt-4 pt-4 border-t border-white/5 flex gap-2">
                           <button onClick={(e) => { e.stopPropagation(); downloadPdf(report.id); }} className="text-[10px] uppercase tracking-widest font-bold text-primary hover:text-primary-fixed border border-primary/20 px-3 py-1 rounded-full">
                             Download PDF
                           </button>
                         </div>
                      )}
                    </div>
                  </div>
                ))}
                {reports.length === 0 && (
                  <div className="col-span-full text-center py-12 text-outline-variant font-mono text-sm">No generated reports in archive.</div>
                )}
              </div>
            </div>

            <div>
              <h2 className="text-lg font-headline font-bold mb-6 flex items-center gap-3 text-on-surface uppercase tracking-[0.2em]">
                <span className="material-symbols-outlined text-tertiary">database</span> Core Datasets
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {datasets.map((dataset) => (
                  <div key={dataset.id} className="clay-surface rounded-2xl p-6 group hover:bg-white/5 transition-all duration-500 flex flex-col border border-white/5">
                    <div className="flex justify-between items-start mb-4">
                      <div className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center text-slate-400 group-hover:scale-110 transition-transform duration-500">
                        <span className="material-symbols-outlined text-sm">lock</span>
                      </div>
                      <span className="text-[10px] font-mono text-slate-400 bg-slate-800/50 px-2 py-1 rounded-full uppercase border border-white/5">
                        {dataset.status}
                      </span>
                    </div>
                    <div>
                      <h3 className="text-on-background font-headline text-lg font-bold mb-1 tracking-tight truncate">{dataset.source_name}</h3>
                      <div className="flex flex-wrap gap-4 mt-4">
                        <div className="flex flex-col">
                          <span className="text-[9px] uppercase tracking-widest text-slate-500">Hash Seq</span>
                          <span className="text-xs font-mono text-on-surface-variant truncate w-24">{dataset.version_hash.slice(0,12)}...</span>
                        </div>
                        <div className="flex flex-col">
                          <span className="text-[9px] uppercase tracking-widest text-slate-500">Records</span>
                          <span className="text-xs font-mono text-on-surface-variant">{dataset.record_count.toLocaleString()}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
                {datasets.length === 0 && (
                   <div className="col-span-full text-center py-12 text-outline-variant font-mono text-sm">No active datasets deployed.</div>
                )}
              </div>
            </div>

          </div>

          {/* Archive Statistics (Right Panel) */}
          <div className="lg:col-span-4 space-y-8">
            <div className="bg-surface-container-low rounded-2xl p-8 border border-white/5">
              <h2 className="text-on-background font-headline text-2xl font-bold mb-8 flex items-center gap-3">
                <span className="material-symbols-outlined text-primary">analytics</span> Archive Statistics
              </h2>
              <div className="space-y-10">
                {/* Stat 1 */}
                <div className="relative">
                  <div className="flex justify-between items-end mb-2">
                    <div>
                      <p className="text-slate-500 text-[10px] uppercase tracking-widest font-bold">Total Processed Rows</p>
                      <h4 className="text-4xl font-headline font-black text-on-background tracking-tighter">{totalRows.toLocaleString()}</h4>
                    </div>
                    <span className="text-primary text-xs font-mono">+4.2%</span>
                  </div>
                  <div className="w-full bg-black/50 h-1.5 rounded-full overflow-hidden border border-white/5">
                    <div className="bg-primary h-full w-[84%] relative">
                      <div className="absolute inset-0 bg-white/20 animate-pulse"></div>
                    </div>
                  </div>
                </div>
                {/* Stat 2 */}
                <div className="relative">
                  <div className="flex justify-between items-end mb-2">
                    <div>
                      <p className="text-slate-500 text-[10px] uppercase tracking-widest font-bold">Memory Health</p>
                      <h4 className="text-4xl font-headline font-black text-on-background tracking-tighter">99.98%</h4>
                    </div>
                    <span className="text-tertiary text-xs font-mono">STABLE</span>
                  </div>
                  <div className="w-full bg-black/50 h-1.5 rounded-full overflow-hidden border border-white/5">
                    <div className="bg-tertiary h-full w-[99.9%] relative">
                      <div className="absolute inset-0 bg-white/20 animate-pulse"></div>
                    </div>
                  </div>
                </div>
                {/* Stat 3 */}
                <div className="relative">
                  <div className="flex justify-between items-end mb-2">
                    <div>
                      <p className="text-slate-500 text-[10px] uppercase tracking-widest font-bold">Vector Retrievals</p>
                      <h4 className="text-4xl font-headline font-black text-on-background tracking-tighter">{reports.length}</h4>
                    </div>
                    <span className="text-green-400 text-xs font-mono drop-shadow-[0_0_5px_rgba(74,222,128,0.5)]">NOMINAL</span>
                  </div>
                  <div className="w-full bg-black/50 h-1.5 rounded-full overflow-hidden border border-white/5">
                    <div className="bg-green-500/50 h-full w-[15%]"></div>
                  </div>
                </div>
              </div>

              <div className="mt-12 pt-8 border-t border-white/5">
                <div className="bg-surface-container-lowest/50 p-4 rounded-xl flex items-start gap-4 border border-white/5">
                  <span className="material-symbols-outlined text-primary text-xl mt-1">info</span>
                  <p className="text-[11px] leading-relaxed text-slate-400 italic">
                    "Archive integrity checked 4 minutes ago. 0 sectors corrupted. Automated deep retrieval protocols are engaged."
                  </p>
                </div>
              </div>
            </div>

            {/* System Visualizer Card Mockup */}
            <div className="bg-surface-container-low rounded-2xl overflow-hidden h-64 relative border border-white/5 group">
              <div className="absolute inset-0 opacity-40 mix-blend-overlay bg-[url('https://images.unsplash.com/photo-1550751827-4bd374c3f58b?auto=format&fit=crop&q=80&w=2070')] bg-cover bg-center grayscale group-hover:grayscale-0 transition-all duration-1000"></div>
              <div className="absolute inset-0 bg-gradient-to-t from-[#131313] via-[#131313]/60 to-transparent"></div>
              
              <div className="relative z-10 p-6 flex flex-col h-full justify-between">
                <p className="text-[10px] text-primary uppercase tracking-[0.3em] font-bold drop-shadow-md">Node Topology Visualizer</p>
                <div className="flex justify-center flex-1 items-center">
                  <div className="relative flex items-center justify-center">
                    <div className="w-24 h-24 rounded-full border border-primary/20 animate-ping absolute"></div>
                    <div className="w-16 h-16 rounded-full border border-primary/40 animate-pulse absolute"></div>
                    <div className="w-8 h-8 rounded-full bg-primary shadow-[0_0_30px_rgba(173,198,255,1)]"></div>
                  </div>
                </div>
                <div className="flex justify-between items-center text-[10px] font-mono text-white/50 uppercase font-bold bg-black/40 px-3 py-2 rounded-lg backdrop-blur mx-auto w-full">
                  <span>Sync: 100%</span>
                  <span>UPTIME: 14,201H</span>
                </div>
              </div>
            </div>
          </div>
        </div>

      </div>
    </AppShell>
  );
}
