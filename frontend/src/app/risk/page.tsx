"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import AppShell from "@/components/AppShell";
import api, { getApiErrorMessage } from "@/lib/api";
import { buildCopilotPath } from "@/lib/workflows";
import { useProtectedPage } from "@/lib/useProtectedPage";

// Lazy load the heavy SVG elements so the JS bundle is split and UI thread isn't blocked on load
const HeavyRiskChart = dynamic(() => import("@/components/HeavyRiskChart"), {
  ssr: false,
  loading: () => <div className="absolute inset-0 flex items-center justify-center text-primary/50 text-sm tracking-widest uppercase">Initializing Neural Synthesizer...</div>
});

interface RiskCard {
  id: string;
  label: string;
  risk: number;
  level: string;
  color: string;
  description: string;
  trend: string;
}

interface RiskPoint {
  week: string;
  satisfaction: number | null;
  riskScore: number | null;
  predicted: number | null;
}

interface RiskResponse {
  forecast: RiskPoint[];
  cards: RiskCard[];
  model_version: string;
  metrics: Record<string, number>;
}

interface DepartmentRiskSummary {
  dept: string;
  satisfaction: number;
  risk: number;
  volume: number;
}

export default function RiskPage() {
  const { user } = useProtectedPage();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [data, setData] = useState<RiskResponse | null>(null);
  const [departments, setDepartments] = useState<DepartmentRiskSummary[]>([]);
  const [lastUpdated, setLastUpdated] = useState("");

  useEffect(() => {
    if (!user) return;
    async function loadRisk() {
      try {
        setError("");
        const [riskResponse, departmentResponse] = await Promise.all([
          api.get<RiskResponse>("/analytics/risk-forecast"),
          api.get<{ summary: DepartmentRiskSummary[] }>("/analytics/departments"),
        ]);
        setData(riskResponse.data);
        setDepartments(departmentResponse.data.summary || []);
        setLastUpdated(new Date().toLocaleTimeString());
      } catch (requestError) {
        setError(getApiErrorMessage(requestError, "Unable to load risk forecast."));
      } finally {
        setLoading(false);
      }
    }

    void loadRisk();
    const interval = window.setInterval(() => {
      void loadRisk();
    }, 25000);
    return () => window.clearInterval(interval);
  }, [user]);

  const derivedMetrics = useMemo(() => {
    const metricValues = Object.values(data?.metrics || {});
    const averageAccuracy = metricValues.length
      ? metricValues.reduce((sum, value) => sum + value, 0) / metricValues.length
      : 0.0;
    const varianceIndex = (data?.forecast || []).reduce((sum, point) => {
      if (point.satisfaction === null || point.predicted === null) return sum;
      return sum + Math.abs(point.predicted - point.satisfaction);
    }, 0) / Math.max((data?.forecast || []).filter((point) => point.satisfaction !== null && point.predicted !== null).length, 1);
    return {
      averageAccuracy,
      highestRisk: data?.cards?.length ? Math.max(...data.cards.map((card) => card.risk)) : 0,
      activePredictions: data?.forecast?.length || 0,
      varianceIndex,
    };
  }, [data]);

  function handleRiskDrilldown(card: RiskCard) {
    router.push(
      buildCopilotPath(
        `Explain ${card.label.toLowerCase()}, why it is at ${card.risk}%, and what remediation should be prioritized next.`,
        true,
      ),
    );
  }

  function handleExecuteRemediation() {
    const topCard = data?.cards?.[0];
    router.push(
      buildCopilotPath(
        `Create a remediation plan for ${topCard?.label || "the current institutional risk portfolio"} using the latest risk forecast and evidence-backed actions.`,
        true,
      ),
    );
  }

  return (
    <AppShell active="risk">
      <div className="max-w-[1600px] mx-auto px-6 py-6 lg:px-12 lg:py-12 relative z-10">
        {/* Hero Section: Institutional Risk Forecast */}
        <div className="grid grid-cols-12 gap-8 mb-16">
        <div className="col-span-12 lg:col-span-8">
          <h1 className="font-headline text-[6rem] font-extrabold leading-[0.85] tracking-tighter text-on-background mb-6 whitespace-nowrap">
            Institutional <br/><span className="text-primary">Risk Forecast.</span>
          </h1>
          <p className="max-w-xl text-on-surface-variant font-light text-xl opacity-80 leading-relaxed">
            Real-time neural synthesis of structural vulnerabilities across the tertiary ecosystem. Powered by Sovereign Intelligence nodes.
          </p>
        </div>
        <div className="col-span-12 lg:col-span-4 flex items-end justify-end">
          <div className="bg-surface-container-high rounded-3xl p-8 border border-white/10 intelligence-pulse backdrop-blur-md">
            <div className="flex items-center gap-2 mb-3 text-tertiary">
              <span className="material-symbols-outlined text-sm">auto_awesome</span>
              <span className="text-[10px] font-headline uppercase tracking-[0.2em] font-bold">Neural Engine Status</span>
            </div>
            <div className="text-3xl font-headline font-bold">Predictive Phase: Alpha-4</div>
            <div className="text-xs text-on-surface-variant mt-2 opacity-60 flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse"></span>
              Synchronized: {data?.model_version || "0.04ms ago"}
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="mb-8 rounded-[2rem] border border-error/30 bg-error/10 px-6 py-4 text-error font-headline">
          <span className="material-symbols-outlined align-middle mr-2">error</span>
          {error}
        </div>
      )}

      {/* Main Risk Curve Card */}
      <div className="grid grid-cols-12 gap-10">
        <div className="col-span-12 lg:col-span-8">
          <div className="bg-surface-container-low/40 rounded-[3rem] p-10 min-h-[550px] relative overflow-hidden group border border-white/10 backdrop-blur-sm clay-surface">
            <div className="flex justify-between items-start mb-12 relative z-10">
              <div>
                <h3 className="font-headline text-2xl font-bold tracking-tight mb-1 text-on-surface">Aggregate Probability Variance</h3>
                <p className="text-[10px] text-neutral-500 uppercase tracking-[0.3em]">Model {data?.model_version || "v4.2"} • Updated {lastUpdated || "syncing"}</p>
              </div>
              <div className="flex gap-4">
                <div className="px-6 py-2 bg-primary/10 rounded-full text-[10px] font-headline font-bold uppercase tracking-widest text-primary border border-primary/20 backdrop-blur-xl">Live Audit</div>
                <div className="px-6 py-2 bg-white/5 rounded-full text-[10px] font-headline font-bold uppercase tracking-widest text-neutral-400 border border-white/5">H1 Forecast</div>
              </div>
            </div>
            
            {/* Lazy Loaded Heavy Chart */}
            <HeavyRiskChart forecast={data?.forecast || []} departments={departments} />
          </div>
        </div>

        {/* Right Side Risk Alert Cards */}
        <div className="col-span-12 lg:col-span-4 space-y-6">
          {loading ? (
            <div className="text-center text-on-surface-variant animate-pulse py-10">Running predictive models...</div>
          ) : (
            (data?.cards || [{
              id: "fallback1", label: "Dropout perception risk", risk: 85, level: "Critical", description: "Systemic shift detected in year-2 cohorts.", color: "error", trend: "up"
            }]).map((card, idx) => {
              // Static map for Tailwind compilation safely
              const colorMaps: Record<string, { iconBox: string, text: string, pill: string }> = {
                error: {
                  iconBox: "bg-error-container/20 text-error",
                  text: "text-error",
                  pill: "text-error bg-error-container/10 border-error/20"
                },
                tertiary: {
                  iconBox: "bg-tertiary-container/20 text-tertiary",
                  text: "text-tertiary",
                  pill: "text-tertiary bg-tertiary-container/10 border-tertiary/20"
                },
                primary: {
                  iconBox: "bg-primary-container/20 text-primary",
                  text: "text-primary",
                  pill: "text-primary bg-primary-container/10 border-primary/20"
                }
              };

              let cKey = "primary";
              let icon = "school";
              if (card.level === "Critical" || card.level === "High" || card.risk >= 60) { cKey = "error"; icon = "warning"; }
              else if (card.level === "Warning" || card.level === "Medium" || card.risk >= 35) { cKey = "tertiary"; icon = "psychology"; }

              const styles = colorMaps[cKey];

              return (
                <div key={card.id || idx} className="clay-surface p-8 border border-white/10 group transition-all duration-500 hover:scale-[1.02]">
                  <div className="flex justify-between items-start mb-6">
                    <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${styles.iconBox}`}>
                      <span className="material-symbols-outlined text-2xl">{icon}</span>
                    </div>
                    <div className={`text-[10px] font-headline font-bold uppercase tracking-[0.2em] px-3 py-1.5 rounded-full border ${styles.pill}`}>
                      {card.level}
                    </div>
                  </div>
                  <h4 className="font-headline font-bold text-xl text-on-surface mb-2">{card.label}</h4>
                  <p className="text-sm text-on-surface-variant font-light leading-relaxed opacity-70">
                    {card.description}
                  </p>
                  <div className="mt-8 flex justify-between items-center">
                    <span className={`text-3xl font-headline font-extrabold ${styles.text}`}>{card.risk}%</span>
                    <button
                      className="w-10 h-10 rounded-full bg-white/5 flex items-center justify-center hover:bg-white/10 transition-colors"
                      onClick={() => handleRiskDrilldown(card)}
                      type="button"
                    >
                      <span className="material-symbols-outlined text-neutral-500 text-sm">arrow_forward_ios</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Footer Metric Bar */}
      <div className="mt-16 flex flex-wrap gap-8 justify-between items-center bg-[#1a1a1a]/40 backdrop-blur-xl rounded-[2rem] p-10 border border-white/10 shadow-2xl">
        <div className="flex gap-16">
          <div>
            <div className="text-[10px] uppercase tracking-[0.3em] text-neutral-500 font-bold mb-3">System Entropy</div>
            <div className="text-4xl font-headline font-extrabold text-on-surface">{(derivedMetrics.highestRisk / 100).toFixed(3)} <span className="text-lg text-primary font-normal align-top ml-1">λ</span></div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-[0.3em] text-neutral-500 font-bold mb-3">Audit Confidence</div>
            <div className="text-4xl font-headline font-extrabold text-on-surface">{(derivedMetrics.averageAccuracy * 100).toFixed(1)}<span className="text-lg text-tertiary font-normal align-top ml-1">%</span></div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-[0.3em] text-neutral-500 font-bold mb-3">Active Predictions</div>
            <div className="text-4xl font-headline font-extrabold text-on-surface">{derivedMetrics.activePredictions}</div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-[0.3em] text-neutral-500 font-bold mb-3">Variance Gap</div>
            <div className="text-4xl font-headline font-extrabold text-on-surface">{derivedMetrics.varianceIndex.toFixed(1)}<span className="text-lg text-primary font-normal align-top ml-1">pts</span></div>
          </div>
        </div>
        <div className="flex items-center gap-8">
          <div className="text-right">
            <div className="text-[10px] uppercase font-bold text-neutral-500 tracking-widest mb-1">Autonomous Mode</div>
            <div className="text-xs text-primary flex items-center gap-2 justify-end font-semibold">
              <span className="w-2 h-2 rounded-full bg-primary animate-pulse"></span> Active Engagement
            </div>
          </div>
          <button
            className="bg-gradient-to-r from-primary to-[#4b8eff] text-on-primary-fixed px-10 py-5 rounded-full font-headline font-extrabold uppercase tracking-[0.2em] text-[10px] hover:scale-105 transition-all shadow-[0_10px_30px_rgba(173,198,255,0.3)] active:scale-95"
            onClick={handleExecuteRemediation}
            type="button"
          >
            Execute Remediation
          </button>
        </div>
        </div>
      </div>
    </AppShell>
  );
}
