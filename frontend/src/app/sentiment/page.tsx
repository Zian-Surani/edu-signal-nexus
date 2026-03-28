"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import AppShell from "@/components/AppShell";
import api, { API_BASE_URL, getApiErrorMessage } from "@/lib/api";
import { buildCopilotPath, generateAndDownloadPdfReport } from "@/lib/workflows";
import { useProtectedPage } from "@/lib/useProtectedPage";

// Lazy load the heavy SVG Streamgraph
const HolographicStreamgraph = dynamic(() => import("@/components/HolographicStreamgraph"), {
  ssr: false,
  loading: () => <div className="absolute inset-0 flex items-center justify-center text-primary/50 text-[10px] uppercase tracking-[0.2em] font-bold animate-pulse">Initializing Streamgraph Vectors...</div>
});

interface TrendPoint {
  month: string;
  positive: number;
  negative: number;
  neutral: number;
}

interface TopicItem {
  name: string;
  value: number;
  color: string;
}

interface DepartmentMatrixCell {
  month_key: string;
  month: string;
  value: number;
  volume: number;
}

interface DepartmentMatrixRow {
  department: string;
  trend_delta: number;
  values: DepartmentMatrixCell[];
}

interface TopicDriftItem {
  department: string;
  dominant_topic: string;
  share: number;
  delta: number;
  volume: number;
  mix: Array<{ topic: string; value: number }>;
}

interface DepartmentAnalyticsResponse {
  sentiment_matrix: {
    months: Array<{ month_key: string; month: string }>;
    rows: DepartmentMatrixRow[];
  };
  topic_drift: TopicDriftItem[];
}

interface FacultySignal {
  id: string;
  name: string;
  department: string;
  score: number;
  sentiment: number;
  learningScore?: number;
  bestMonth?: string;
  bestWindow?: string;
}

interface StreamEvent {
  type: string;
  source_name?: string;
  timestamp: string;
}

export default function SentimentPage() {
  const { user } = useProtectedPage();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [trend, setTrend] = useState<TrendPoint[]>([]);
  const [topics, setTopics] = useState<TopicItem[]>([]);
  const [events, setEvents] = useState<StreamEvent[]>([]);
  const [sentimentMatrix, setSentimentMatrix] = useState<DepartmentAnalyticsResponse["sentiment_matrix"]>({ months: [], rows: [] });
  const [topicDrift, setTopicDrift] = useState<TopicDriftItem[]>([]);
  const [facultySignals, setFacultySignals] = useState<FacultySignal[]>([]);
  const [lastUpdated, setLastUpdated] = useState("");

  async function loadSentiment() {
    try {
      setError("");
      const [trendResponse, topicsResponse, departmentResponse, facultyResponse] = await Promise.all([
        api.get<TrendPoint[]>("/analytics/sentiment-trend"),
        api.get<{ distribution: TopicItem[] }>("/analytics/topics"),
        api.get<DepartmentAnalyticsResponse>("/analytics/departments"),
        api.get<{ items: FacultySignal[] }>("/analytics/faculty"),
      ]);
      setTrend(trendResponse.data);
      setTopics(topicsResponse.data.distribution);
      setSentimentMatrix(departmentResponse.data.sentiment_matrix || { months: [], rows: [] });
      setTopicDrift(departmentResponse.data.topic_drift || []);
      setFacultySignals(facultyResponse.data.items || []);
      setLastUpdated(new Date().toLocaleTimeString());
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "Unable to load sentiment flow data."));
    } finally {
      setLoading(false);
    }
  }

  const loadSentimentRef = useRef(loadSentiment);
  loadSentimentRef.current = loadSentiment;

  useEffect(() => {
    if (!user) return;
    void loadSentiment();
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const interval = window.setInterval(() => {
      void loadSentimentRef.current();
    }, 25000);
    return () => window.clearInterval(interval);
  }, [user]);

  useEffect(() => {
    if (!user || typeof window === "undefined") return;
    const token = window.localStorage.getItem("token");
    if (!token) return;

    const stream = new EventSource(`${API_BASE_URL}/analytics/stream?token=${encodeURIComponent(token)}`);
    stream.addEventListener("analytics", (event) => {
      const payload = JSON.parse((event as MessageEvent).data) as { type: string; source_name?: string };
      setEvents((current) => [{ ...payload, timestamp: new Date().toLocaleTimeString() }, ...current].slice(0, 10));
      void loadSentiment();
    });

    return () => stream.close();
  }, [user]);

  const globalSentiment = trend.length ? (trend.slice(-1)[0].positive).toFixed(1) : "82.4";
  const sentimentDrift = useMemo(() => {
    if (trend.length < 2) {
      return "0.0%";
    }
    const latest = trend[trend.length - 1].positive;
    const previous = trend[trend.length - 2].positive;
    return `${(latest - previous).toFixed(1)}%`;
  }, [trend]);
  const peakTopic = topics[0];
  const strongestMonth = useMemo(() => {
    if (!trend.length) return null;
    return trend.reduce((best, current) => (current.positive > best.positive ? current : best));
  }, [trend]);
  const highestPressureMonth = useMemo(() => {
    if (!trend.length) return null;
    return trend.reduce((worst, current) => (current.negative > worst.negative ? current : worst));
  }, [trend]);
  const divergenceLeader = useMemo(() => {
    if (!topicDrift.length) return null;
    return [...topicDrift].sort((left, right) => Math.abs(right.delta) - Math.abs(left.delta) || right.share - left.share)[0];
  }, [topicDrift]);
  const recoveryLeader = useMemo(() => {
    if (!sentimentMatrix.rows.length) return null;
    return [...sentimentMatrix.rows].sort((left, right) => right.trend_delta - left.trend_delta)[0];
  }, [sentimentMatrix]);
  const pressureLeader = useMemo(() => {
    if (!sentimentMatrix.rows.length) return null;
    return [...sentimentMatrix.rows].sort((left, right) => left.trend_delta - right.trend_delta)[0];
  }, [sentimentMatrix]);
  const learningLeader = useMemo(() => {
    if (!facultySignals.length) return null;
    return [...facultySignals].sort((left, right) => (right.learningScore || 0) - (left.learningScore || 0))[0];
  }, [facultySignals]);
  const synthesisItems = useMemo(
    () => [
      {
        headline: "RECOVERY_SIGNAL",
        detail: recoveryLeader
          ? `${recoveryLeader.department} is recovering fastest at ${recoveryLeader.trend_delta > 0 ? "+" : ""}${recoveryLeader.trend_delta} pts across the current monthly window.`
          : "Recovery signal will appear after the next sentiment refresh.",
      },
      {
        headline: "FRICTION_SOURCE",
        detail: divergenceLeader
          ? `${divergenceLeader.department} is concentrating on ${divergenceLeader.dominant_topic} at ${divergenceLeader.share}% share, which is explaining the current sentiment drag.`
          : "Friction source is still being synthesized from current topic drift.",
      },
      {
        headline: "BEST_TEACHING_WINDOW",
        detail: learningLeader
          ? `${learningLeader.name} peaks in ${learningLeader.bestMonth || "the current cycle"} with the strongest window during ${learningLeader.bestWindow || "weekday daytime"}.`
          : "Teaching window inference will appear after faculty analytics refresh.",
      },
      {
        headline: "PRESSURE_MONTH",
        detail: highestPressureMonth
          ? `${highestPressureMonth.month} carried the highest negative flow at ${highestPressureMonth.negative}%, while ${strongestMonth?.month || "the latest month"} remains the strongest recovery band.`
          : "Pressure month inference is still warming up.",
      },
    ],
    [divergenceLeader, highestPressureMonth, learningLeader, recoveryLeader, strongestMonth],
  );
  const divergenceConfidence = divergenceLeader
    ? Math.min(98, 68 + divergenceLeader.share * 0.28 + Math.min(divergenceLeader.volume, 100) * 0.12)
    : 78.4;

  async function handleExportAuditReport() {
    setError("");
    try {
      await generateAndDownloadPdfReport(api, ["sentiment", "kpi", "dept"]);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "Unable to export the sentiment audit report."));
    }
  }

  function handleNeuralBalancing() {
    router.push(
      buildCopilotPath(
        `Investigate the current sentiment drift around ${peakTopic?.name || "the dominant topic cluster"} and propose a balancing plan.`,
        true,
      ),
    );
  }

  return (
    <AppShell active="sentiment">
      {/* Background Holographic Grid */}
      <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI0MCIgaGVpZ2h0PSI0MCI+CjxyZWN0IHdpZHRoPSI0MCIgaGVpZ2h0PSI0MCIgZmlsbD0ibm9uZSIvPgo8cGF0aCBkPSJNMCAweDQwIEwwIDQwIiBzdHJva2U9InJnYmEoMjU1LDI1NSwyNTUsMC4wMykiIHN0cm9rZS13aWR0aD0iMSIvPgo8cGF0aCBkPSJNMCA0MCBMMCAwIiBzdHJva2U9InJnYmEoMjU1LDI1NSwyNTUsMC4wMykiIHN0cm9rZS13aWR0aD0iMSIvPgo8L3N2Zz4=')] opacity-20 pointer-events-none z-0"></div>

      <div className="max-w-[1600px] mx-auto px-6 py-6 lg:px-12 lg:py-12 relative z-10 flex flex-col min-h-[90vh]">
        {error ? (
          <div className="mb-8 rounded-[2rem] border border-error/30 bg-error/10 px-6 py-4 text-error font-headline z-10 relative">
             <span className="material-symbols-outlined align-middle mr-2">error</span> {error}
          </div>
        ) : null}

        <div className="flex-1 flex flex-col lg:flex-row gap-8">
          {/* Streamgraph Core Section */}
          <section className="flex-1 flex flex-col relative z-10 overflow-hidden">
            <header className="mb-12 flex flex-col md:flex-row justify-between md:items-end gap-6">
              <div>
                <h1 className="text-5xl md:text-6xl font-headline font-extrabold tracking-tighter text-on-surface mb-2">Sentiment Flow</h1>
                <p className="text-on-surface-variant font-body text-lg max-w-xl font-light">
                  Real-time emotional telemetry mapping Institutional Neural Nodes across global infrastructure.
                </p>
              </div>
              <div className="flex gap-4">
                <div className="px-6 py-3 bg-surface-container-highest/50 rounded-full flex items-center gap-4 border border-outline-variant/10 backdrop-blur">
                  <span className="w-2 h-2 rounded-full bg-tertiary shadow-[0_0_10px_#dcb8ff] animate-pulse"></span>
                  <span className="text-xs font-headline font-bold uppercase tracking-widest text-on-surface">Neural Live</span>
                  <span className="text-[10px] font-mono text-outline-variant">{lastUpdated || "Syncing..."}</span>
                </div>
              </div>
            </header>

            {/* Massive Streamgraph Visualizer */}
            <div className="flex-1 relative rounded-2xl bg-surface-container-lowest/40 backdrop-blur-md border border-white/5 overflow-hidden min-h-[400px]">
              <HolographicStreamgraph trend={trend} />

              {/* Glow Tails Overlay */}
              <div className="absolute top-1/4 right-0 w-1/3 h-1/2 bg-gradient-to-l from-primary/10 to-transparent blur-[60px] pointer-events-none"></div>
              <div className="absolute bottom-1/4 left-0 w-1/4 h-1/2 bg-gradient-to-r from-tertiary/10 to-transparent blur-[60px] pointer-events-none"></div>
            </div>

            <footer className="mt-8">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-surface-container-low/80 p-6 rounded-xl border border-white/5 transition-colors hover:bg-surface-container-high">
                  <div className="text-[10px] uppercase tracking-widest text-outline font-headline font-bold mb-1">Global Sentiment</div>
                  <div className="text-3xl font-headline font-black text-primary">{globalSentiment}<span className="text-sm opacity-50 ml-1">v.p</span></div>
                </div>
                <div className="bg-surface-container-low/80 p-6 rounded-xl border border-white/5 transition-colors hover:bg-surface-container-high">
                  <div className="text-[10px] uppercase tracking-widest text-outline font-headline font-bold mb-1">Neural Drift</div>
                  <div className="text-3xl font-headline font-black text-tertiary">{sentimentDrift}</div>
                </div>
                <div className="bg-surface-container-low/80 p-6 rounded-xl border border-white/5 transition-colors hover:bg-surface-container-high">
                  <div className="text-[10px] uppercase tracking-widest text-outline font-headline font-bold mb-1">Peak Frequency</div>
                  <div className="text-3xl font-headline font-black text-on-surface">{trend.length || "--"}<span className="text-sm opacity-50 ml-1">pts</span></div>
                </div>
                <div className="bg-surface-container-low/80 p-6 rounded-xl border border-white/5 transition-colors hover:bg-surface-container-high">
                  <div className="text-[10px] uppercase tracking-widest text-outline font-headline font-bold mb-1">Stream Topics</div>
                  <div className="text-3xl font-headline font-black text-primary-container">{topics.length || 7}</div>
                </div>
              </div>
            </footer>
          </section>

          {/* Contextual Sidebar */}
          <aside className="w-full lg:w-[420px] bg-surface-container-lowest/60 backdrop-blur-2xl border border-white/5 rounded-2xl p-8 flex flex-col gap-8 z-20 shadow-2xl">
            {/* Current Emotional Peak summary based on topics */}
            <div className="space-y-6">
              <div className="flex items-center gap-3">
                <span className="material-symbols-outlined text-error" style={{ fontVariationSettings: "'FILL' 1" }}>warning</span>
                <h2 className="text-xs font-headline font-extrabold uppercase tracking-[0.2em] text-on-surface">Top Neural Divergence</h2>
              </div>
              <div className="relative p-8 rounded-xl bg-gradient-to-br from-error/10 to-transparent border border-error/20 overflow-hidden shadow-[0_0_20px_rgba(255,180,171,0.05)]">
                <div className="absolute top-0 right-0 p-4 opacity-10">
                  <span className="material-symbols-outlined text-8xl">bolt</span>
                </div>
                <h3 className="text-3xl font-headline font-extrabold tracking-tighter text-on-surface mb-4">
                  Volume Spike: {divergenceLeader?.dominant_topic || topics[0]?.name || "Analytics"}
                </h3>
                <p className="text-on-surface-variant text-sm leading-relaxed mb-6 font-light">
                  {divergenceLeader
                    ? `${divergenceLeader.department} is showing the sharpest narrative shift around ${divergenceLeader.dominant_topic}. The swing is strongest where topic share is ${divergenceLeader.share}% and the monthly delta is ${divergenceLeader.delta > 0 ? "+" : ""}${divergenceLeader.delta}%.`
                    : `Systemic tension detected across ${topics[0]?.name || "primary"} nodes. Pattern correlates with high-frequency feedback cycles and neural load imbalance.`}
                </p>
                <div className="flex items-center justify-between text-[10px] font-headline font-black uppercase tracking-widest border-t border-error/10 pt-4">
                  <span className="text-error">Confidence: {divergenceConfidence.toFixed(1)}%</span>
                  <span className="text-on-surface-variant text-right">Dominance: {divergenceLeader?.share || topics[0]?.value || 0}%</span>
                </div>
              </div>
            </div>

            {/* Root Cause Synthesis (Terminal) mapping Event Streams */}
            <div className="flex-1 flex flex-col space-y-6 min-h-[400px]">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="material-symbols-outlined text-tertiary">psychology</span>
                  <h2 className="text-xs font-headline font-extrabold uppercase tracking-[0.2em] text-on-surface">AI Synthesis</h2>
                </div>
                <span className="text-[10px] font-mono text-tertiary animate-pulse">{lastUpdated ? `LIVE_${lastUpdated.replaceAll(":", "")}` : "SYSTEM_LISTENING..."}</span>
              </div>
              <div className="flex-1 bg-[#0a0a0a] rounded-xl p-6 font-mono text-[11px] leading-relaxed text-tertiary/90 border border-tertiary/20 shadow-inner overflow-hidden flex flex-col">
                <div className="mb-4 text-tertiary/50 border-b border-tertiary/10 pb-2 flex justify-between uppercase tracking-widest font-bold">
                  <span>Terminal // stream-monitor</span>
                  <span>PID: 8402</span>
                </div>
                <div className="space-y-4 flex-1 overflow-hidden relative">
                  <p><span className="text-white">&gt;&gt; INITIALIZING_SYNTHESIS_PROTOCOLS...</span></p>

                  {(events.length
                    ? events.map((evt, idx) => (
                        <div key={`${evt.type}-${idx}`} className="animate-in fade-in slide-in-from-bottom-2 duration-500">
                          <p><span className="text-white">&gt;&gt; {evt.type.toUpperCase()}_DETECTED:</span> Source [{evt.source_name || "UNKNOWN"}]. <span className="text-on-surface-variant ml-2">{evt.timestamp}</span></p>
                        </div>
                      ))
                    : synthesisItems.map((item, idx) => (
                        <div key={item.headline} className="animate-in fade-in slide-in-from-bottom-2 duration-500">
                          <p><span className="text-white">&gt;&gt; {item.headline}:</span> <span className="text-slate-300">{item.detail}</span> <span className="text-on-surface-variant ml-2">{idx + 1}/4</span></p>
                        </div>
                      )))}

                  <div className="w-full h-1 bg-white/5 absolute bottom-0 left-0 overflow-hidden">
                    <div className="h-full bg-tertiary w-3/4 shadow-[0_0_10px_#dcb8ff] rounded-r-full"></div>
                  </div>
                </div>
              </div>
            </div>
            
            {/* Action Cluster */}
            <div className="flex flex-col gap-4 mt-auto">
              <button
                className="w-full py-4 bg-surface-container-high hover:bg-white/5 text-on-surface font-headline font-bold text-[10px] uppercase tracking-[0.2em] rounded-full border border-outline-variant/20 transition-all flex items-center justify-center gap-3"
                disabled={loading}
                onClick={handleExportAuditReport}
                type="button"
              >
                <span className="material-symbols-outlined text-sm">ios_share</span> Export Audit Report
              </button>
              <button
                className="w-full py-4 bg-tertiary hover:bg-tertiary-fixed text-on-tertiary-container font-headline font-bold text-[10px] uppercase tracking-[0.2em] rounded-full transition-all flex items-center justify-center gap-3 shadow-[0_4px_15px_rgba(220,184,255,0.2)]"
                disabled={loading}
                onClick={handleNeuralBalancing}
                type="button"
              >
                <span className="material-symbols-outlined text-sm">bolt</span> Initiate Neural Balancing
              </button>
            </div>
          </aside>
        </div>

        <section className="mt-8 grid grid-cols-1 gap-8 xl:grid-cols-5">
          <div className="xl:col-span-3 rounded-2xl border border-white/5 bg-surface-container-lowest/60 p-8 backdrop-blur-2xl">
            <div className="mb-6">
              <h2 className="text-xl font-headline font-bold text-white">Department Sentiment Heatmap</h2>
              <p className="mt-1 text-xs font-semibold uppercase tracking-widest text-neutral-500">Month-by-month resilience view across academic units</p>
            </div>
            <div className="overflow-x-auto">
              <div className="min-w-[640px]">
                <div
                  className="grid gap-2"
                  style={{ gridTemplateColumns: `180px repeat(${Math.max(sentimentMatrix.months.length, 1)}, minmax(0, 1fr))` }}
                >
                  <div className="px-3 py-2 text-[10px] font-bold uppercase tracking-widest text-neutral-500">Department</div>
                  {sentimentMatrix.months.map((month) => (
                    <div key={month.month_key} className="px-3 py-2 text-center text-[10px] font-bold uppercase tracking-widest text-neutral-500">
                      {month.month}
                    </div>
                  ))}
                  {sentimentMatrix.rows.map((row) => (
                    <React.Fragment key={row.department}>
                      <div className="rounded-2xl border border-white/5 bg-white/5 px-4 py-3">
                        <div className="text-sm font-bold text-white">{row.department}</div>
                        <div className={`mt-1 text-[10px] font-bold uppercase tracking-widest ${row.trend_delta >= 0 ? "text-primary" : "text-error"}`}>
                          {row.trend_delta > 0 ? "+" : ""}{row.trend_delta} pts
                        </div>
                      </div>
                      {row.values.map((value) => (
                        <div
                          key={`${row.department}-${value.month_key}`}
                          className="rounded-2xl border border-white/5 px-3 py-3 text-center"
                          style={{
                            background: `linear-gradient(180deg, rgba(173,198,255,${Math.max(0.08, value.value / 140)}) 0%, rgba(18,18,18,0.88) 100%)`,
                          }}
                        >
                          <div className="text-sm font-black text-white">{value.value.toFixed(0)}</div>
                          <div className="mt-1 text-[9px] font-bold uppercase tracking-widest text-white/60">{value.volume} rows</div>
                        </div>
                      ))}
                    </React.Fragment>
                  ))}
                </div>
                {!sentimentMatrix.rows.length ? (
                  <div className="mt-4 rounded-2xl border border-white/5 bg-white/5 px-4 py-6 text-center text-sm text-on-surface-variant">
                    Department sentiment heatmap will populate after analytics refresh completes.
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          <div className="xl:col-span-2 rounded-2xl border border-white/5 bg-surface-container-lowest/60 p-8 backdrop-blur-2xl">
            <div className="mb-6">
              <h2 className="text-xl font-headline font-bold text-white">Topic Drift By Department</h2>
              <p className="mt-1 text-xs font-semibold uppercase tracking-widest text-neutral-500">Latest concentration shifts in department-level conversation</p>
            </div>
            <div className="space-y-4">
              {topicDrift.map((item) => (
                <div key={item.department} className="rounded-[1.75rem] border border-white/5 bg-white/5 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-black uppercase tracking-widest text-primary-fixed-dim">{item.department}</div>
                      <div className="mt-2 text-lg font-headline font-black text-white">{item.dominant_topic}</div>
                    </div>
                    <div className={`rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-widest ${item.delta >= 0 ? "bg-primary/10 text-primary" : "bg-error/10 text-error"}`}>
                      {item.delta > 0 ? "+" : ""}{item.delta}%
                    </div>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <div className="rounded-2xl bg-black/20 p-3">
                      <div className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">Current Share</div>
                      <div className="mt-2 text-lg font-black text-tertiary">{item.share}%</div>
                    </div>
                    <div className="rounded-2xl bg-black/20 p-3">
                      <div className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">Volume</div>
                      <div className="mt-2 text-lg font-black text-white">{item.volume}</div>
                    </div>
                  </div>
                  <div className="mt-4 space-y-2">
                    {item.mix.map((mixItem) => (
                      <div key={`${item.department}-${mixItem.topic}`} className="space-y-1">
                        <div className="flex items-center justify-between text-xs text-slate-300">
                          <span>{mixItem.topic}</span>
                          <span>{mixItem.value}%</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-black/30">
                          <div className="h-full rounded-full bg-gradient-to-r from-primary to-tertiary" style={{ width: `${mixItem.value}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
              {!topicDrift.length ? (
                <div className="rounded-2xl border border-white/5 bg-white/5 px-4 py-6 text-center text-sm text-on-surface-variant">
                  Topic drift signals will appear once department-level topics are available.
                </div>
              ) : null}
            </div>
          </div>
        </section>
        <section className="mt-8 grid grid-cols-1 gap-6 xl:grid-cols-3">
          <div className="rounded-2xl border border-white/5 bg-surface-container-lowest/60 p-6 backdrop-blur-2xl">
            <div className="text-[10px] font-bold uppercase tracking-widest text-primary-fixed-dim">Why Sentiment Is Strong</div>
            <div className="mt-3 text-xl font-headline font-black text-white">{strongestMonth?.month || "Current cycle"} recovery band</div>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              {recoveryLeader
                ? `${recoveryLeader.department} is carrying the strongest month-over-month lift, which is reinforcing the positive flow across ${strongestMonth?.month || "the latest cycle"}.`
                : "Recovery notes will appear after the next department refresh."}
            </p>
          </div>
          <div className="rounded-2xl border border-white/5 bg-surface-container-lowest/60 p-6 backdrop-blur-2xl">
            <div className="text-[10px] font-bold uppercase tracking-widest text-error">Why Sentiment Is Low</div>
            <div className="mt-3 text-xl font-headline font-black text-white">{highestPressureMonth?.month || "Current cycle"} pressure window</div>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              {pressureLeader && divergenceLeader
                ? `${pressureLeader.department} is under the most pressure, with ${divergenceLeader.dominant_topic} acting as the clearest drag on perception.`
                : "Pressure diagnostics will appear once the latest trend window is available."}
            </p>
          </div>
          <div className="rounded-2xl border border-white/5 bg-surface-container-lowest/60 p-6 backdrop-blur-2xl">
            <div className="text-[10px] font-bold uppercase tracking-widest text-tertiary">Best Teaching Window</div>
            <div className="mt-3 text-xl font-headline font-black text-white">{learningLeader?.name || "Faculty signal warming up"}</div>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              {learningLeader
                ? `${learningLeader.name} peaks in ${learningLeader.bestMonth || "the current cycle"} and performs best during ${learningLeader.bestWindow || "weekday daytime"}, with a learning score of ${learningLeader.learningScore?.toFixed(0) || "--"}.`
                : "Best teaching-window inference will appear after faculty analytics refresh."}
            </p>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
