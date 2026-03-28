"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import AppShell from "@/components/AppShell";
import ReportMarkdown from "@/components/ReportMarkdown";
import api, { getApiErrorMessage } from "@/lib/api";
import { buildCopilotPath } from "@/lib/workflows";
import { useProtectedPage } from "@/lib/useProtectedPage";

// Lazy load the holographic line chart
const HolographicChart = dynamic(() => import("@/components/HolographicChart"), {
  ssr: false,
  loading: () => <div className="mt-8 flex items-center justify-center h-[350px] text-primary/50 text-sm tracking-widest uppercase rounded-[1.8rem] border border-white/10 bg-[#0a121d]">Loading Holographic Trend...</div>
});

interface OverviewResponse {
  feedback_volume: number;
  risk_score: number;
  narrative: string;
  kpis: Record<string, { value: number | string; change: number; label: string; status: string }>;
}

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

interface DepartmentSummary {
  dept: string;
  satisfaction: number;
  risk: number;
  volume: number;
}

interface InterventionItem {
  department: string;
  focus: string;
  current_sentiment: number;
  projected_sentiment: number;
  risk_before: number;
  risk_after: number;
  timeline: string;
  action: string;
  status: string;
}

interface DepartmentAnalyticsResponse {
  summary: DepartmentSummary[];
  interventions: InterventionItem[];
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

interface IntelligenceAlert {
  id: string;
  title: string;
  detail: string;
  severity: "critical" | "watch" | "stable" | "opportunity";
  metric: string;
}

interface IntelligenceDriver {
  label: string;
  share: number;
  detail: string;
}

interface BestMoment {
  faculty: string;
  department: string;
  best_month: string;
  best_window: string;
  learning_score: number;
}

interface IntelligenceResponse {
  alerts: IntelligenceAlert[];
  explainability: {
    positive_drivers: IntelligenceDriver[];
    negative_drivers: IntelligenceDriver[];
    best_moments: BestMoment[];
    narrative: string;
  };
  weekly_brief: string;
}

const kpiIcons: Record<string, { icon: string; colorClass: string; bgClass: string; statusClass: string }> = {
  satisfactionIndex: { icon: "monitoring", colorClass: "text-primary", bgClass: "bg-primary/10", statusClass: "" },
  teachingQuality: { icon: "school", colorClass: "text-tertiary", bgClass: "bg-tertiary/10", statusClass: "text-neutral-500" },
  emotionalDistress: { icon: "mood", colorClass: "text-emerald-400", bgClass: "bg-emerald-400/10", statusClass: "text-neutral-500" },
  infrastructure: { icon: "architecture", colorClass: "text-neutral-400", bgClass: "bg-neutral-400/10", statusClass: "text-neutral-500" },
  placementConf: { icon: "work", colorClass: "text-primary-container", bgClass: "bg-primary-container/10", statusClass: "text-neutral-500" },
};

const topicPalette = ["#adc6ff", "#dcb8ff", "#4b8eff", "#8b90a0", "#74c69d", "#f4a261"];

export default function DashboardPage() {
  const { user } = useProtectedPage();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [trend, setTrend] = useState<TrendPoint[]>([]);
  const [topics, setTopics] = useState<TopicItem[]>([]);
  const [departments, setDepartments] = useState<DepartmentSummary[]>([]);
  const [interventions, setInterventions] = useState<InterventionItem[]>([]);
  const [facultySignals, setFacultySignals] = useState<FacultySignal[]>([]);
  const [intelligence, setIntelligence] = useState<IntelligenceResponse | null>(null);
  const [lastUpdated, setLastUpdated] = useState("");

  async function loadDashboard() {
    try {
      setError("");
      const [overviewResponse, trendResponse, topicsResponse, departmentResponse, facultyResponse, intelligenceResponse] = await Promise.all([
        api.get<OverviewResponse>("/analytics/overview"),
        api.get<TrendPoint[]>("/analytics/sentiment-trend"),
        api.get<{ distribution: TopicItem[] }>("/analytics/topics"),
        api.get<DepartmentAnalyticsResponse>("/analytics/departments"),
        api.get<{ items: FacultySignal[] }>("/analytics/faculty"),
        api.get<IntelligenceResponse>("/analytics/intelligence"),
      ]);
      setOverview(overviewResponse.data);
      setTrend(trendResponse.data);
      setTopics(topicsResponse.data.distribution);
      setDepartments(departmentResponse.data.summary);
      setInterventions(departmentResponse.data.interventions || []);
      setFacultySignals(facultyResponse.data.items || []);
      setIntelligence(intelligenceResponse.data);
      setLastUpdated(new Date().toLocaleTimeString());
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "Unable to load the dashboard right now."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!user) return;
    void loadDashboard();
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const interval = window.setInterval(() => {
      void loadDashboard();
    }, 25000);
    return () => window.clearInterval(interval);
  }, [user]);

  function handleRefresh() {
    setLoading(true);
    void loadDashboard();
  }

  function handleAnalyzeSnapshot() {
    const focus = donutTopics[0]?.name || "the strongest institutional topic";
    router.push(
      buildCopilotPath(
        `Summarize the current institutional dashboard, explain why ${focus} is dominant, and recommend the next remediation step.`,
        true,
      ),
    );
  }

  function handleOpenIntervention(item: InterventionItem) {
    router.push(
      buildCopilotPath(
        `Create an intervention brief for ${item.department}. Focus area: ${item.focus}. Current sentiment is ${item.current_sentiment}% and projected sentiment after action is ${item.projected_sentiment}%. Recommend concrete steps for ${item.timeline}.`,
        true,
      ),
    );
  }

  const activeTopics = topics.filter((topic) => topic.value > 0);
  const totalTopicValue = activeTopics.reduce((sum, topic) => sum + topic.value, 0);
  const donutTopics = totalTopicValue
    ? activeTopics.map((topic, index) => ({
        ...topic,
        chartColor: topicPalette[index % topicPalette.length],
        share: topic.value / totalTopicValue,
      }))
    : [];

  let runningShare = 0;
  const donutBackground = donutTopics.length
    ? `conic-gradient(from -90deg, ${donutTopics
        .map((topic) => {
          const start = runningShare * 100;
          runningShare += topic.share;
          const end = runningShare * 100;
          return `${topic.chartColor} ${start}% ${end}%`;
        })
        .join(", ")})`
    : "conic-gradient(from -90deg, #353534 0% 100%)";
  const peakMonth = trend.length
    ? trend.reduce((best, current) => (current.positive > best.positive ? current : best))
    : null;
  const volatility = trend.length
    ? (
        trend.reduce((sum, current, index) => {
          if (index === 0) return sum;
          return sum + Math.abs(current.positive - trend[index - 1].positive);
        }, 0) / Math.max(trend.length - 1, 1)
      ).toFixed(1)
    : "0.0";
  const signalConfidence = Math.min(99, 72 + trend.length * 2.5 + Math.min(topics.length, 6) * 2).toFixed(1);
  const learningLeaders = [...facultySignals]
    .sort((left, right) => (right.learningScore || 0) - (left.learningScore || 0))
    .slice(0, 3);
  const severityStyles: Record<IntelligenceAlert["severity"], string> = {
    critical: "border-error/30 bg-error/10 text-error",
    watch: "border-tertiary/25 bg-tertiary/10 text-tertiary",
    stable: "border-primary/25 bg-primary/10 text-primary",
    opportunity: "border-emerald-400/25 bg-emerald-400/10 text-emerald-300",
  };

  return (
    <AppShell active="dashboard">
      <div className="max-w-[1600px] mx-auto px-6 py-6 lg:px-12 lg:py-12 relative z-10">
        {/* Hero Header Section */}
        <section className="mb-16 flex flex-col items-start gap-8 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <span className="inline-block px-3 py-1 rounded-full bg-tertiary/10 text-tertiary text-[10px] font-bold tracking-[0.2em] uppercase mb-4 intelligence-pulse">Active AI Governance</span>
            <h2 className="font-headline font-extrabold text-5xl md:text-6xl tracking-tighter text-on-surface mb-4">
              Institutional <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary via-tertiary to-primary-container">Pulse.</span>
            </h2>
            <p className="text-neutral-500 text-lg font-light leading-relaxed">
              {overview?.narrative || (
                <>System-wide sentiment synthesis. Emotional landscape remains <span className="text-primary font-semibold italic">Constructive</span> with localized volatility in Infrastructure sectors.</>
              )}
            </p>
          </div>
          <div className="flex gap-4">
            <div className="clay-card p-6 rounded-xl flex flex-col items-center justify-center min-w-[140px]">
              <span className="text-[10px] font-bold text-neutral-500 uppercase tracking-widest mb-1">Risk Score</span>
              <div className="text-4xl font-headline font-black text-error">{overview?.risk_score ?? "02"}</div>
              <span className="text-[8px] text-error-container mt-1 font-bold">{overview?.risk_score && overview.risk_score < 10 ? "STABLE" : "MONITOR"}</span>
            </div>
          </div>
        </section>

        {error ? (
          <div className="mb-8 rounded-[2rem] border border-error/30 bg-error/10 px-6 py-4 text-error font-headline">
            <span className="material-symbols-outlined align-middle mr-2">error</span> {error}
          </div>
        ) : null}

        {/* Floating Clay KPI Tiles */}
        {loading ? (
          <div className="text-center text-on-surface-variant animate-pulse py-10 clay-card rounded-xl">Running predictive metrics snapshot...</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-6 mb-12">
            {Object.entries(overview?.kpis || {}).map(([key, card]) => {
              const iconDef = kpiIcons[key] || { icon: "monitoring", colorClass: "text-primary", bgClass: "bg-primary/10", statusClass: "text-neutral-500" };
              return (
                <div key={key} className="clay-card p-8 rounded-xl border border-white/5 group hover:scale-[1.02] transition-transform duration-500">
                  <div className="flex justify-between items-start mb-6">
                    <span className={`material-symbols-outlined text-3xl ${iconDef.colorClass}`}>{iconDef.icon}</span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${iconDef.colorClass} ${iconDef.bgClass}`}>
                      {card.change > 0 ? "+" : ""}{card.change}%
                    </span>
                  </div>
                  <div className="text-3xl font-headline font-extrabold mb-1">{card.value}</div>
                  <div className="text-xs font-bold text-neutral-500 uppercase tracking-tighter">{card.label.slice(0, 18)}</div>
                </div>
              );
            })}
          </div>
        )}

        {/* Main Canvas Grid */}
        <div className="grid grid-cols-12 gap-8">
          {/* Large Holographic Chart */}
          <div className="col-span-12 lg:col-span-8 clay-card p-10 rounded-xl relative overflow-hidden intelligence-pulse">
            <div className="flex justify-between items-center mb-12 relative z-10">
              <div>
                <h3 className="font-headline font-bold text-xl tracking-tight">Holographic Sentiment Trend</h3>
                <p className="text-neutral-500 text-xs font-semibold uppercase tracking-widest mt-1">Real-time Synthesis Alpha-7</p>
              </div>
              <div className="flex gap-2">
                <span className="w-3 h-3 rounded-full bg-primary ring-4 ring-primary/20"></span>
                <span className="w-3 h-3 rounded-full bg-tertiary ring-4 ring-tertiary/20"></span>
                <span className="w-3 h-3 rounded-full bg-outline-variant ring-4 ring-outline-variant/20"></span>
              </div>
            </div>

            <HolographicChart trend={trend} />

            <div className="grid grid-cols-4 mt-8 pt-8 border-t border-white/5 text-center relative z-10">
              <div>
                <p className="text-[10px] text-neutral-500 font-bold uppercase mb-1">Peak Intensity</p>
                <p className="font-headline font-bold text-primary">{peakMonth?.month || "Live"}</p>
              </div>
              <div>
                <p className="text-[10px] text-neutral-500 font-bold uppercase mb-1">Volatility</p>
                <p className="font-headline font-bold">{volatility}%</p>
              </div>
              <div>
                <p className="text-[10px] text-neutral-500 font-bold uppercase mb-1">Confidence</p>
                <p className="font-headline font-bold">{signalConfidence}%</p>
              </div>
              <div>
                <p className="text-[10px] text-neutral-500 font-bold uppercase mb-1">Last Sync</p>
                <p className="font-headline font-bold text-tertiary">{lastUpdated || "--"}</p>
              </div>
            </div>
          </div>

          {/* Topic Distribution Donut */}
          <div className="col-span-12 lg:col-span-4 clay-card p-10 rounded-xl">
            <h3 className="font-headline font-bold text-xl tracking-tight mb-8">Topic Distribution</h3>
            <div className="relative flex justify-center py-4">
              <div className="relative flex h-64 w-64 items-center justify-center rounded-full bg-surface-container-highest shadow-[inset_0_0_28px_rgba(0,0,0,0.45),0_18px_40px_rgba(0,0,0,0.24)]">
                <div
                  className="absolute inset-[14px] rounded-full"
                  style={{ background: donutBackground }}
                />
                <div className="absolute inset-[36px] rounded-full bg-[radial-gradient(circle_at_top,#202020,#151515_70%)] shadow-[inset_0_0_24px_rgba(0,0,0,0.5)]" />
                <div className="relative text-center">
                  <p className="text-4xl font-headline font-black">{topics.length}</p>
                  <p className="text-[10px] text-neutral-500 font-bold uppercase tracking-widest mt-1">Unique Topics</p>
                </div>
              </div>
            </div>
            <div className="space-y-4 mt-10">
              {donutTopics.length ? (
                donutTopics.slice(0, 4).map((topic) => {
                  const percentage = Math.round(topic.share * 100);
                  return (
                    <div key={topic.name} className="flex justify-between items-center text-sm">
                      <div className="flex items-center gap-3">
                        <span className="w-3 h-3 rounded-full" style={{ backgroundColor: topic.chartColor }}></span>
                        <span className="font-semibold text-neutral-300 truncate w-[160px]">{topic.name}</span>
                      </div>
                      <span className="font-headline font-bold">{percentage}%</span>
                    </div>
                  );
                })
              ) : (
                <div className="rounded-2xl border border-white/5 bg-white/5 px-4 py-5 text-center text-sm font-medium text-neutral-500">
                  Topic synthesis is still warming up. Distribution will appear after the first classified signals arrive.
                </div>
              )}
            </div>
          </div>

          {/* Department Comparison Heatmap */}
          <div className="col-span-12 clay-card p-10 rounded-xl">
            <div className="flex justify-between items-end mb-12">
              <div>
                <h3 className="font-headline font-bold text-xl tracking-tight">Department Comparison Database</h3>
                <p className="text-neutral-500 text-xs font-semibold uppercase tracking-widest mt-1">Efficiency x Satisfaction metrics</p>
              </div>
              <div className="flex gap-4">
                <button
                  className="px-6 py-2 bg-gradient-to-r from-primary to-primary-container text-on-primary-fixed rounded-full text-[10px] font-bold uppercase tracking-widest shadow-[0_4px_15px_rgba(173,198,255,0.2)]"
                  onClick={handleRefresh}
                  type="button"
                >
                  Refresh Unit
                </button>
              </div>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {/* Column Labels */}
              <div className="text-[10px] font-bold text-neutral-500 uppercase tracking-widest text-center py-4">Department</div>
              <div className="text-[10px] font-bold text-neutral-500 uppercase tracking-widest text-center py-4">Satisfaction Score</div>
              <div className="text-[10px] font-bold text-neutral-500 uppercase tracking-widest text-center py-4">Risk Coefficient</div>
              <div className="text-[10px] font-bold text-neutral-500 uppercase tracking-widest text-center py-4">Feedback Volume</div>

              {departments.slice(0, 4).map(dept => (
                <React.Fragment key={dept.dept}>
                  <div className="text-xs font-bold text-neutral-300 flex items-center p-4 bg-white/5 rounded-lg border border-white/5">{dept.dept}</div>
                  <div className="aspect-[5/1] rounded-lg bg-primary/20 flex items-center justify-center text-primary font-bold">{dept.satisfaction}%</div>
                  <div className={`aspect-[5/1] rounded-lg ${dept.risk > 40 ? 'bg-error/20 text-error' : 'bg-tertiary/20 text-tertiary'} flex items-center justify-center font-bold`}>{dept.risk}%</div>
                  <div className="aspect-[5/1] rounded-lg bg-white/5 flex items-center justify-center text-white font-bold">{dept.volume}</div>
                </React.Fragment>
              ))}
            </div>
            <div className="mt-8 flex justify-end gap-6 items-center">
              <span className="text-[10px] font-bold text-neutral-500 uppercase tracking-widest">Efficiency Gradient</span>
              <div className="flex gap-1 h-3 w-48 rounded-full overflow-hidden">
                <div className="flex-1 bg-surface-container-highest"></div>
                <div className="flex-1 bg-primary/40"></div>
                <div className="flex-1 bg-primary/70"></div>
                <div className="flex-1 bg-primary"></div>
              </div>
            </div>
          </div>

          <div className="col-span-12 grid grid-cols-1 gap-6 xl:grid-cols-5">
            <div className="clay-card rounded-xl p-8 xl:col-span-2">
              <div className="mb-6 flex items-center justify-between">
                <div>
                  <h3 className="font-headline text-xl font-bold tracking-tight">Alert Center</h3>
                  <p className="mt-1 text-xs font-semibold uppercase tracking-widest text-neutral-500">What needs attention right now</p>
                </div>
                <span className="material-symbols-outlined text-primary">notifications_active</span>
              </div>
              <div className="space-y-4">
                {(intelligence?.alerts || []).map((alert) => (
                  <div key={alert.id} className="rounded-[1.5rem] border border-white/5 bg-white/5 p-5">
                    <div className="mb-3 flex items-start justify-between gap-3">
                      <div className="text-sm font-headline font-black text-white">{alert.title}</div>
                      <span className={`rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-widest ${severityStyles[alert.severity]}`}>
                        {alert.metric}
                      </span>
                    </div>
                    <p className="text-sm leading-relaxed text-slate-300">{alert.detail}</p>
                  </div>
                ))}
                {!intelligence?.alerts?.length ? (
                  <div className="rounded-[1.5rem] border border-white/5 bg-white/5 p-5 text-sm text-neutral-400">
                    Alert center will populate after the next analytics refresh.
                  </div>
                ) : null}
              </div>
            </div>

            <div className="clay-card rounded-xl p-8 xl:col-span-3">
              <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                <div>
                  <h3 className="font-headline text-xl font-bold tracking-tight">Explainability Brief</h3>
                  <p className="mt-1 text-xs font-semibold uppercase tracking-widest text-neutral-500">Why sentiment is moving and when learning is strongest</p>
                </div>
                <button
                  className="rounded-full border border-white/10 px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-white transition-colors hover:bg-white/5"
                  onClick={handleAnalyzeSnapshot}
                  type="button"
                >
                  Open Copilot Brief
                </button>
              </div>
              <div className="rounded-[1.75rem] border border-white/5 bg-black/20 p-5">
                <ReportMarkdown content={intelligence?.weekly_brief || "## Weekly Intelligence Brief\n\n- **Status:** Waiting for the next analytics refresh."} />
              </div>
              <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div className="rounded-[1.5rem] border border-white/5 bg-white/5 p-5">
                  <div className="mb-3 text-xs font-black uppercase tracking-widest text-primary-fixed-dim">What is helping sentiment</div>
                  <div className="space-y-3">
                    {(intelligence?.explainability.positive_drivers || []).map((driver) => (
                      <div key={driver.label} className="rounded-2xl bg-black/20 p-4">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-sm font-black text-white">{driver.label}</span>
                          <span className="text-[10px] font-bold uppercase tracking-widest text-primary">{driver.share}%</span>
                        </div>
                        <p className="mt-2 text-sm leading-relaxed text-slate-300">{driver.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="rounded-[1.5rem] border border-white/5 bg-white/5 p-5">
                  <div className="mb-3 text-xs font-black uppercase tracking-widest text-tertiary">What is dragging sentiment</div>
                  <div className="space-y-3">
                    {(intelligence?.explainability.negative_drivers || []).map((driver) => (
                      <div key={driver.label} className="rounded-2xl bg-black/20 p-4">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-sm font-black text-white">{driver.label}</span>
                          <span className="text-[10px] font-bold uppercase tracking-widest text-tertiary">{driver.share}%</span>
                        </div>
                        <p className="mt-2 text-sm leading-relaxed text-slate-300">{driver.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <div className="mt-6 rounded-[1.5rem] border border-white/5 bg-white/5 p-5">
                <div className="mb-4 text-xs font-black uppercase tracking-widest text-neutral-500">Best teaching windows</div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  {(intelligence?.explainability.best_moments || []).map((moment) => (
                    <div key={`${moment.faculty}-${moment.best_month}`} className="rounded-2xl bg-black/20 p-4">
                      <div className="text-[10px] font-black uppercase tracking-widest text-primary-fixed-dim">{moment.department}</div>
                      <div className="mt-2 text-sm font-black text-white">{moment.faculty}</div>
                      <div className="mt-3 text-xs text-slate-300">
                        Strongest around {moment.best_month} during {moment.best_window}.
                      </div>
                      <div className="mt-3 text-[10px] font-bold uppercase tracking-widest text-primary">
                        Learn {moment.learning_score.toFixed(0)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="col-span-12 clay-card rounded-xl p-10">
            <div className="mb-8 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
              <div>
                <h3 className="font-headline font-bold text-xl tracking-tight">Intervention Tracker</h3>
                <p className="mt-1 text-xs font-semibold uppercase tracking-widest text-neutral-500">Before and after sentiment simulations for the next recovery cycle</p>
              </div>
              <button
                className="rounded-full border border-white/10 px-5 py-2 text-[10px] font-bold uppercase tracking-widest text-white transition-colors hover:bg-white/5"
                onClick={handleAnalyzeSnapshot}
                type="button"
              >
                Open Global Brief
              </button>
            </div>
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
              {interventions.map((item) => (
                <div key={item.department} className="rounded-[1.75rem] border border-white/5 bg-white/5 p-6">
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-black uppercase tracking-widest text-primary-fixed-dim">{item.department}</div>
                      <div className="mt-2 text-lg font-headline font-black text-white">{item.focus}</div>
                    </div>
                    <span className="rounded-full border border-tertiary/20 bg-tertiary/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-tertiary">
                      {item.status}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-2xl bg-black/20 p-4">
                      <div className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">Sentiment</div>
                      <div className="mt-2 text-lg font-black text-primary">{item.current_sentiment}%</div>
                      <div className="text-xs text-slate-400">Projected {item.projected_sentiment}%</div>
                    </div>
                    <div className="rounded-2xl bg-black/20 p-4">
                      <div className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">Risk</div>
                      <div className="mt-2 text-lg font-black text-white">{item.risk_before}%</div>
                      <div className="text-xs text-slate-400">Projected {item.risk_after}%</div>
                    </div>
                  </div>
                  <p className="mt-4 text-sm leading-relaxed text-slate-300">{item.action}</p>
                  <div className="mt-5 flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">{item.timeline}</span>
                    <button
                      className="rounded-full bg-primary/15 px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-primary transition-colors hover:bg-primary/25"
                      onClick={() => handleOpenIntervention(item)}
                      type="button"
                    >
                      Launch Brief
                    </button>
                  </div>
                </div>
              ))}
              {!interventions.length ? (
                <div className="rounded-[1.75rem] border border-white/5 bg-white/5 p-6 text-sm text-neutral-400 xl:col-span-3">
                  Intervention tracker will appear after the next analytics refresh cycle.
                </div>
              ) : null}
            </div>
          </div>
          <div className="col-span-12 clay-card rounded-xl p-10">
            <div className="mb-8">
              <h3 className="font-headline font-bold text-xl tracking-tight">Learning Signal Leaders</h3>
              <p className="mt-1 text-xs font-semibold uppercase tracking-widest text-neutral-500">Faculty most associated with strong learning, clarity, and rating outcomes</p>
            </div>
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
              {learningLeaders.map((item) => (
                <div key={item.id} className="rounded-[1.75rem] border border-white/5 bg-white/5 p-6">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-black uppercase tracking-widest text-primary-fixed-dim">{item.department}</div>
                      <div className="mt-2 text-lg font-headline font-black text-white">{item.name}</div>
                    </div>
                    <span className="rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-primary">
                      Learn {item.learningScore?.toFixed(0) ?? "--"}
                    </span>
                  </div>
                  <div className="mt-5 grid grid-cols-2 gap-3">
                    <div className="rounded-2xl bg-black/20 p-4">
                      <div className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">Teacher Rating</div>
                      <div className="mt-2 text-lg font-black text-white">{item.score}/10</div>
                    </div>
                    <div className="rounded-2xl bg-black/20 p-4">
                      <div className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">Sentiment</div>
                      <div className="mt-2 text-lg font-black text-tertiary">{item.sentiment}%</div>
                    </div>
                  </div>
                  <p className="mt-4 text-sm leading-relaxed text-slate-300">
                    Best observed in {item.bestMonth || "the current cycle"} during {item.bestWindow || "weekday daytime"}.
                  </p>
                </div>
              ))}
              {!learningLeaders.length ? (
                <div className="rounded-[1.75rem] border border-white/5 bg-white/5 p-6 text-sm text-neutral-400 xl:col-span-3">
                  Learning-signal leaders will appear after the next faculty analytics refresh.
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
      
      {/* Floating Action Intelligence Trigger */}
      <div className="fixed bottom-12 right-12 z-50">
        <button
          className="group flex items-center gap-4 bg-tertiary hover:bg-tertiary-fixed-dim p-2 pl-6 rounded-[2rem] shadow-[0_10px_30px_rgba(220,184,255,0.2)] transition-all duration-500 hover:scale-105 active:scale-95"
          onClick={handleAnalyzeSnapshot}
          type="button"
        >
          <span className="text-[10px] font-black uppercase tracking-widest text-on-tertiary opacity-0 group-hover:opacity-100 -translate-x-4 group-hover:translate-x-0 transition-all duration-500">Analyze Snapshot</span>
          <div className="w-12 h-12 rounded-full bg-on-tertiary flex items-center justify-center shadow-lg">
            <span className="material-symbols-outlined text-tertiary text-2xl">auto_awesome</span>
          </div>
        </button>
      </div>
    </AppShell>
  );
}
