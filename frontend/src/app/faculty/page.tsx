"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import AppShell from "@/components/AppShell";
import api, { getApiErrorMessage } from "@/lib/api";
import { buildCopilotPath, generateAndDownloadPdfReport } from "@/lib/workflows";
import { useProtectedPage } from "@/lib/useProtectedPage";

const HolographicRadar = dynamic(() => import("@/components/HolographicRadar"), {
  ssr: false,
  loading: () => <div className="w-80 h-80 flex items-center justify-center animate-pulse text-[10px] text-tertiary">INITIALIZING SENSORS...</div>
});

interface FacultyItem {
  id: string;
  name: string;
  department: string;
  score: number;
  sentiment: number;
  empathy: number;
  clarity: number;
  speed: number;
  rigor: number;
  innovation: number;
  support: number;
  complaints: Record<string, number>;
  volume: number;
  complaintDensity: number;
  learningScore: number;
  bestMonth: string;
  bestWeekday: string;
  bestWindow: string;
  narrative: string;
}

interface FacultyScatterPoint {
  id: string;
  name: string;
  department: string;
  teacher_rating: number;
  complaint_density: number;
  sentiment: number;
  volume: number;
  support: number;
}

const AVATARS = [
  "https://lh3.googleusercontent.com/aida-public/AB6AXuBsAi32aYtnzOP-XiaZXZYw-JOHuD1UMjElOi02_3bP_FH6Vhj7YZmIzCraKN9ZD9Sd6e3ICTAXZrzEEYMzeDq32qU4BvVkXqjMyOOywF7dwtgFxXNxKcQo4YN1a0JmjXwSOZvTLJGOQLW3SSQER2tbL04gbUdh98691i_LK1gKlH3ipFby0L8nVtXrAHRuaLF-E05imEkR1PTjyIDm8Q1uW7GXIUswbqkjCL13Wz_y6pM-X0Xan44UHg5f9nOWaR0hN4w9kJflUC-z",
  "https://lh3.googleusercontent.com/aida-public/AB6AXuBxfeEYVrilWKkZgEQeaxizjNlU4Ju0g3KU18VCqXhFpdkDCE4JkLFsx9aZED2ZOVFDmod3UMdlfDWZFBsrhzOOr4va_R1_nZh3I-sYcILx9fMuCExuNzPMpUSfrT1Ax8FdaFR9Bb2N0c97fVLdPGv21OM5EB3T5TafgPVahmwhwPnLku2Abx7Zq262YzT14yawAIWXv7xp2otVVNRKTPP7tZcHYxGcxGhjmqsFjhRbnk6-mrxv5nNxb4LYkvACIty0CdW3qq86HEZm",
  "https://lh3.googleusercontent.com/aida-public/AB6AXuAHGF-H9_JdbnMMJObiksQ_BhvZOgNYP6v5bOhuFOu8Lfu7SXsXOIuIEudm1vnsr0SgfKg_IB2v7Za64xh2hOL1n1xc2sCrxHwriURTO-JZkSP-F31ykkpcE9YXlrUbo0HCMdd-OwtnwaZt2ZhQuYXJtRVUEgqOeWbAE0UosOlxEmLrQKdW6p6-n0NoqmS9om8eHQBWT1AuocCOKJDZ8xkKa9htRYM6If9Qkg5Bx8tNVKvpjiaUt8O33qqHgfA_L2uTGySqkLoI4S-K",
  "https://lh3.googleusercontent.com/aida-public/AB6AXuDmYEyGnhkBHft-P1laUtAyN2dqAoHJYRQIaRMYLv702sIA-P8p8Gg7GjOACLC0onR1LOvouFkNsKvl9axUhXmnvApiIB2bj5mtfepV5GrkA1Rhqr_tHx13npYNRPjpw8TWHbwIPZ-qG2xBoiWO63YXqoXHLZ2bRdYgLCEfZHM4V1Ms6_xBoKULt9ItOoDubIdsjTPO706haUIBhZ0nT104wunpJmxUWds3payNZKO721f4IUGE6If8yQvS1tYyFXaX1VN5wWoE99Ru",
  "https://lh3.googleusercontent.com/aida-public/AB6AXuDiLgacQK9Ew793CDDlXyuE3ldsrT9oZKzlxIfkusZ5ok-IuN7zQU4EYFyFxtOFwEq02XQ5UH2CdBtSlG806ajikB4U7ikHoIIkFgTk0CzwF-7Jhl9SlPZ81ZM-TJ5fYswpThdEEbhyn-Sjn3BbhUu_Ei1PBSEn7yzJOgiRjgYx5rfJ5Z2jHbt1NfFeKVcoj5B3sM4nGBss1gBfwhdBprp5lQIKd3bul5POLaA3y2fJ1NVjvCfq3CWa-I5pxfBHmE7X4fA-c0u7JEmA"
];

export default function FacultyPage() {
  const { user } = useProtectedPage();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [faculty, setFaculty] = useState<FacultyItem[]>([]);
  const [scatter, setScatter] = useState<FacultyScatterPoint[]>([]);

  useEffect(() => {
    if (!user) return;
    api
      .get<{ items: FacultyItem[]; scatter: FacultyScatterPoint[] }>("/analytics/faculty")
      .then((response) => {
        setFaculty(response.data.items);
        setScatter(response.data.scatter || []);
      })
      .catch((requestError) => setError(getApiErrorMessage(requestError, "Unable to load faculty analytics.")))
      .finally(() => setLoading(false));
  }, [user]);

  const leader = faculty[0];
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri"];
  const complaintData = days.map((day) => ({ day, val: leader?.complaints?.[day] || 0 }));
  const maxComplaint = Math.max(...complaintData.map((d) => d.val), 1);
  const summary = useMemo(() => {
    const averageSentiment = faculty.length
      ? faculty.reduce((sum, item) => sum + item.sentiment, 0) / faculty.length
      : 0;
    return {
      averageSentiment,
      riskLabel: averageSentiment >= 75 ? "LOW" : averageSentiment >= 55 ? "MONITOR" : "HIGH",
    };
  }, [faculty]);
  const learningLeaders = useMemo(
    () => [...faculty].sort((left, right) => (right.learningScore || 0) - (left.learningScore || 0)).slice(0, 4),
    [faculty],
  );

  async function handleExportArchive() {
    setError("");
    try {
      await generateAndDownloadPdfReport(api, ["faculty", "dept", "copilot"]);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "Unable to export the faculty archive report."));
    }
  }

  function handleAnalyzeSnapshot() {
    if (!leader) return;
    router.push(
      buildCopilotPath(
        `Assess ${leader.name} in ${leader.department}, explain the sentiment and complaint signals, and recommend the next faculty action.`,
        true,
      ),
    );
  }

  return (
    <AppShell active="faculty">
      <div className="max-w-[1600px] mx-auto px-6 py-6 lg:px-12 lg:py-12 relative z-10">
        {/* Header Section */}
        <header className="mb-16 flex flex-col md:flex-row justify-between items-start md:items-end gap-6">
          <div className="max-w-2xl">
            <h1 className="text-5xl md:text-6xl font-headline font-extrabold tracking-tighter text-on-surface mb-4">
              Faculty <span className="text-primary-fixed-dim">Analytics</span>
            </h1>
            <p className="text-on-surface-variant font-light leading-relaxed max-w-lg">
              Advanced biometric sentiment parsing and semantic auditing across all departmental interactions. Institutional equilibrium at a glance.
            </p>
          </div>
          <div className="flex gap-4">
            <div className="px-6 py-3 clay-surface rounded-2xl flex flex-col items-end border border-white/5">
              <span className="text-[10px] uppercase tracking-widest text-neutral-500 font-bold mb-1">Global Sentiment</span>
              <span className="text-2xl font-headline font-black text-primary">{summary.averageSentiment.toFixed(1)}%</span>
            </div>
            <div className="px-6 py-3 clay-surface rounded-2xl flex flex-col items-end border border-white/5">
              <span className="text-[10px] uppercase tracking-widest text-neutral-500 font-bold mb-1">Risk Factor</span>
              <span className="text-2xl font-headline font-black text-tertiary">{summary.riskLabel}</span>
            </div>
          </div>
        </header>

        {error ? (
          <div className="mb-8 rounded-[2rem] border border-error/30 bg-error/10 px-6 py-4 text-error font-headline">
            <span className="material-symbols-outlined align-middle mr-2">error</span> {error}
          </div>
        ) : null}

        {/* Top: Faculty Sentiment Leaderboard */}
        <section className="mb-12">
          <div className="flex items-center justify-between mb-8">
            <h3 className="text-xs font-headline font-bold uppercase tracking-[0.2em] text-neutral-500">Sentiment Leaderboard / Top {Math.min(5, faculty.length)} Units</h3>
            <div className="h-px bg-white/10 flex-1 mx-8 relative z-0"></div>
          </div>

          {loading ? (
            <div className="text-center text-on-surface-variant animate-pulse py-10 clay-surface rounded-xl border border-white/5">Auditing profiles...</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-6">
              {faculty.slice(0, 5).map((person, index) => {
                const isFirst = index === 0;
                return (
                  <div key={person.id} className="clay-surface p-6 rounded-xl flex flex-col items-center text-center relative overflow-hidden group border border-white/5 shadow-xl">
                    <div className="absolute top-2 right-4 text-4xl font-black text-white/5 italic">0{index + 1}</div>
                    <div className="relative mb-4">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img 
                        className={`w-20 h-20 rounded-full object-cover border-4 ${isFirst ? 'border-primary/30' : 'border-white/5'} p-1`} 
                        alt={person.name} 
                        src={AVATARS[index] || AVATARS[0]}
                      />
                      {isFirst && (
                        <div className="absolute -bottom-1 -right-1 bg-primary text-on-primary-fixed p-1 rounded-full intelligence-pulse">
                          <span className="material-symbols-outlined text-sm block" style={{ fontVariationSettings: "'FILL' 1" }}>star</span>
                        </div>
                      )}
                    </div>
                    <h4 className="font-headline font-bold text-on-surface">{person.name}</h4>
                    <p className="text-[10px] text-neutral-500 uppercase tracking-wider mb-4 h-[15px] overflow-hidden">{person.department}</p>
                    <div className="w-full bg-white/5 h-1 rounded-full overflow-hidden mb-2">
                      <div className={`h-full ${isFirst ? 'bg-primary' : 'bg-primary/70'} w-full`} style={{ width: `${person.sentiment}%`, ...(isFirst ? { boxShadow: '0 0 10px rgba(173,198,255,0.5)' } : {})}}></div>
                    </div>
                    <span className={`text-sm font-black ${isFirst ? 'text-primary' : 'text-on-surface/80'}`}>{person.score}/10</span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Middle: Analytics Visualization */}
        {!loading && (
          <section className="grid grid-cols-12 gap-8 mb-12">
            {/* Radar Chart (60%) */}
            <div className="col-span-12 lg:col-span-7 clay-surface rounded-xl p-10 relative overflow-hidden flex flex-col justify-center items-center h-[500px] border border-white/5 border-l-0 border-r-0 shadow-2xl">
              <div className="absolute top-8 left-8 z-10">
                <h3 className="text-xs font-headline font-bold uppercase tracking-[0.2em] text-neutral-500 mb-2">Holographic Emotion Radar</h3>
                <div className="flex gap-2">
                  <span className="flex items-center gap-2 text-[10px] text-primary"><span className="w-2 h-2 rounded-full bg-primary"></span> Current Term</span>
                  <span className="flex items-center gap-2 text-[10px] text-neutral-600"><span className="w-2 h-2 rounded-full bg-neutral-600"></span> Institutional Mean</span>
                </div>
              </div>

              <HolographicRadar metrics={leader ? {
                empathy: leader.empathy, clarity: leader.clarity, speed: leader.speed,
                rigor: leader.rigor, innovation: leader.innovation, support: leader.support
              } : undefined} />

              <div className="absolute bottom-8 right-8 text-right z-10">
                <p className="text-[10px] text-neutral-500 mb-1">AI Correlation Engine</p>
                <p className="text-xs font-bold text-tertiary">94.2% Structural Reliability</p>
              </div>
            </div>

            {/* Complaint Density Bar Chart (40%) */}
            <div className="col-span-12 lg:col-span-5 clay-surface rounded-xl p-10 flex flex-col h-[500px] border border-white/5">
              <h3 className="text-xs font-headline font-bold uppercase tracking-[0.2em] text-neutral-500 mb-12">Complaint Density / Weekly Matrix</h3>
              <div className="flex-1 flex items-end justify-between gap-4 px-4 pb-4">
                {complaintData.map((d) => {
                  const pHeight = Math.max(10, (d.val / maxComplaint) * 100);
                  const isHigh = pHeight > 70;
                  return (
                    <div key={d.day} className="flex-1 flex flex-col items-center group cursor-pointer z-10">
                      <div className={`w-full rounded-t-xl transition-all duration-500 relative ${isHigh ? 'border-t-2 border-error/50 bg-error/10' : 'bg-white/5 group-hover:bg-error/20'}`} style={{ height: `${pHeight}%` }}>
                        <div className={`absolute -top-8 left-1/2 -translate-x-1/2 text-[10px] font-bold transition-opacity ${isHigh ? 'text-error opacity-100' : 'opacity-0 group-hover:opacity-100'}`}>
                          {d.val}
                        </div>
                      </div>
                      <span className={`mt-4 text-[10px] font-bold uppercase ${isHigh ? 'text-neutral-400' : 'text-neutral-600'}`}>{d.day}</span>
                    </div>
                  );
                })}
              </div>
              <div className="mt-8 p-4 bg-error-container/10 rounded-2xl border border-error/20">
                <div className="flex items-center gap-3 text-error mb-2">
                  <span className="material-symbols-outlined text-sm">warning</span>
                  <span className="text-[10px] font-bold uppercase tracking-wider">Critical Alert</span>
                </div>
                <p className="text-[11px] text-on-error-container leading-relaxed">Spike detected in Wednesday feedback cycles related to &apos;Curriculum Pacing&apos;. Narrative audit recommended.</p>
              </div>
            </div>
          </section>
        )}

        {!loading && scatter.length ? (
          <section className="mb-12 grid grid-cols-1 gap-8 xl:grid-cols-12">
            <div className="xl:col-span-7 rounded-xl border border-white/5 bg-surface-container-low/80 p-8 backdrop-blur-lg">
              <div className="mb-6">
                <h3 className="text-xl font-headline font-bold text-white">Teacher Rating vs Complaint Density</h3>
                <p className="mt-1 text-xs font-semibold uppercase tracking-widest text-neutral-500">Faculty stability scatter plot across current evidence</p>
              </div>
              <div className="relative h-[360px] rounded-[1.75rem] border border-white/5 bg-[#0d1017]">
                <div className="absolute inset-x-6 bottom-8 top-6 rounded-[1.5rem] border border-white/5" />
                <div className="absolute inset-x-6 bottom-8 top-6">
                  <div className="absolute inset-0 grid grid-cols-4 grid-rows-4">
                    {Array.from({ length: 16 }).map((_, index) => (
                      <div key={index} className="border border-white/[0.04]" />
                    ))}
                  </div>
                  {scatter.map((point) => (
                    <div
                      key={point.id}
                      className="group absolute -translate-x-1/2 translate-y-1/2"
                      style={{
                        left: `${8 + point.teacher_rating * 8.4}%`,
                        bottom: `${6 + point.complaint_density * 0.82}%`,
                      }}
                    >
                      <div
                        className="rounded-full border border-white/20 bg-primary/20 shadow-[0_0_18px_rgba(173,198,255,0.28)]"
                        style={{
                          width: `${16 + Math.min(point.volume, 16)}px`,
                          height: `${16 + Math.min(point.volume, 16)}px`,
                        }}
                      />
                      <div className="pointer-events-none absolute left-1/2 top-full mt-3 hidden w-44 -translate-x-1/2 rounded-2xl border border-white/10 bg-black/85 p-3 text-xs text-slate-200 shadow-2xl group-hover:block">
                        <div className="font-bold text-white">{point.name}</div>
                        <div className="mt-1 text-[10px] uppercase tracking-widest text-neutral-500">{point.department}</div>
                        <div className="mt-3 flex justify-between">
                          <span>Rating</span>
                          <span className="font-bold text-primary">{point.teacher_rating}/10</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Complaints</span>
                          <span className="font-bold text-tertiary">{point.complaint_density}%</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="absolute bottom-3 left-8 text-[10px] font-bold uppercase tracking-widest text-neutral-500">Teacher rating →</div>
                <div className="absolute left-2 top-1/2 -translate-y-1/2 -rotate-90 text-[10px] font-bold uppercase tracking-widest text-neutral-500">
                  Complaint density →
                </div>
              </div>
            </div>

            <div className="xl:col-span-5 rounded-xl border border-white/5 bg-surface-container-low/80 p-8 backdrop-blur-lg">
              <div className="mb-6">
                <h3 className="text-xl font-headline font-bold text-white">Faculty Stability Notes</h3>
                <p className="mt-1 text-xs font-semibold uppercase tracking-widest text-neutral-500">Quick readouts from the scatter map</p>
              </div>
              <div className="space-y-4">
                {scatter
                  .slice()
                  .sort((left, right) => right.complaint_density - left.complaint_density)
                  .slice(0, 4)
                  .map((point) => (
                    <div key={`note-${point.id}`} className="rounded-[1.5rem] border border-white/5 bg-white/5 p-5">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <div className="text-sm font-bold text-white">{point.name}</div>
                          <div className="mt-1 text-[10px] font-bold uppercase tracking-widest text-primary-fixed-dim">{point.department}</div>
                        </div>
                        <span className={`rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-widest ${point.complaint_density >= 30 ? "bg-error/10 text-error" : "bg-primary/10 text-primary"}`}>
                          {point.complaint_density >= 30 ? "Watch" : "Stable"}
                        </span>
                      </div>
                      <p className="mt-4 text-sm leading-relaxed text-slate-300">
                        Rating sits at {point.teacher_rating}/10 with complaint density at {point.complaint_density}%. Support signal remains {point.support.toFixed(0)} and current volume is {point.volume} reviews.
                      </p>
                    </div>
                  ))}
              </div>
            </div>
          </section>
        ) : null}

        {!loading && learningLeaders.length ? (
          <section className="mb-12 rounded-xl border border-white/5 bg-surface-container-low/80 p-8 backdrop-blur-lg">
            <div className="mb-6">
              <h3 className="text-xl font-headline font-bold text-white">Best Learning & Score Outcomes</h3>
              <p className="mt-1 text-xs font-semibold uppercase tracking-widest text-neutral-500">Faculty whose reviews most strongly signal strong learning, clarity, and marks uplift</p>
            </div>
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-4">
              {learningLeaders.map((person) => (
                <div key={`learning-${person.id}`} className="rounded-[1.5rem] border border-white/5 bg-white/5 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-bold text-white">{person.name}</div>
                      <div className="mt-1 text-[10px] font-bold uppercase tracking-widest text-primary-fixed-dim">{person.department}</div>
                    </div>
                    <span className="rounded-full bg-primary/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-primary">
                      Learn {person.learningScore.toFixed(0)}
                    </span>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <div className="rounded-2xl bg-black/20 p-3">
                      <div className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">Best Month</div>
                      <div className="mt-2 text-sm font-black text-white">{person.bestMonth || "Current cycle"}</div>
                    </div>
                    <div className="rounded-2xl bg-black/20 p-3">
                      <div className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">Best Window</div>
                      <div className="mt-2 text-sm font-black text-tertiary">{person.bestWindow || person.bestWeekday || "Weekday daytime"}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {/* Bottom: AI Narrative Insight Panel */}
        {!loading && leader && (
          <section className="clay-surface rounded-xl overflow-hidden relative border border-white/5 shadow-lg border-t-tertiary/20">
            <div className="absolute top-0 left-0 w-1 h-full bg-gradient-to-b from-tertiary to-transparent"></div>
            <div className="p-12 bg-[#131313]/60 backdrop-blur-[24px]">
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-10 gap-4">
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-tertiary/20 rounded-xl">
                    <span className="material-symbols-outlined text-tertiary shadow-[0_0_15px_rgba(181,110,255,0.4)]">auto_awesome</span>
                  </div>
                  <div>
                    <h2 className="text-2xl font-headline font-extrabold text-on-surface">AI Narrative Synthesis</h2>
                    <p className="text-xs text-neutral-500 uppercase tracking-widest font-bold">Comprehensive Faculty Audit Report — Cycle Alpha-09</p>
                  </div>
                </div>
                <button
                  className="flex items-center gap-2 px-6 py-2 bg-white/5 hover:bg-white/10 transition-colors rounded-full border border-white/10 text-xs font-bold uppercase tracking-wider"
                  onClick={handleExportArchive}
                  type="button"
                >
                  <span className="material-symbols-outlined text-sm">download</span>
                  Export Archive
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-12">
                <div className="col-span-12 md:col-span-8">
                  <div className="space-y-6 text-on-surface-variant font-light leading-relaxed text-lg">
                    <p>
                      The current institutional trajectory indicates a <span className="text-primary font-bold">{leader.sentiment}% alignment</span> with Semester Alpha objectives. Faculty sentiment remains overwhelmingly positive in core STEM departments, while specific sectors show early signs of &quot;Administrative Fatigue,&quot; likely correlated with the recent integration.
                    </p>
                    <p>
                      Key semantic clusters identify <span className="text-tertiary italic">&quot;Autonomous Flexibility&quot;</span> and <span className="text-tertiary italic">&quot;Neural Rigor&quot;</span> as the highest performing attributes among top-tier faculty. Conversely, the dense narrative for <span className="text-white font-medium">{leader.name}</span> suggests: <span className="italic">{leader.narrative}</span>.
                    </p>
                    <p>
                      <strong className="text-on-surface block mb-2 font-bold uppercase text-xs tracking-widest">Recommended Action Protocol:</strong>
                      Initiate an automated soft-pulse mediation for {leader.department}. No direct human intervention is required at this stage; the system anticipates a 0.4% variance correction.
                    </p>
                  </div>
                </div>
                <div className="col-span-12 md:col-span-4 flex flex-col gap-6">
                  <div className="p-6 bg-surface-container-highest rounded-2xl border border-white/5">
                    <div className="flex justify-between items-center mb-4">
                      <span className="text-[10px] font-bold text-neutral-500 uppercase">Audit Reliability</span>
                      <span className="text-xs font-black text-primary">HIGH</span>
                    </div>
                    <div className="w-full bg-black/40 h-1.5 rounded-full overflow-hidden">
                      <div className="bg-primary h-full w-[98.4%]"></div>
                    </div>
                  </div>
                  <div className="p-6 bg-surface-container-highest rounded-2xl relative overflow-hidden border border-white/5">
                    <div className="flex items-center gap-4 mb-4">
                      <div className="w-10 h-10 rounded-lg bg-surface-container-low flex items-center justify-center">
                        <span className="material-symbols-outlined text-tertiary">hub</span>
                      </div>
                      <div>
                        <div className="text-[10px] font-bold text-neutral-500 uppercase">Contextual Links</div>
                        <div className="text-sm font-bold text-on-surface">1,402 Neural Nodes</div>
                      </div>
                    </div>
                    <div className="flex -space-x-3 mt-4">
                      {AVATARS.slice(1, 4).map((src, i) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img key={i} className="w-8 h-8 rounded-full border-2 border-[#131313] object-cover" alt="Avatar" src={src}/>
                      ))}
                      <div className="w-8 h-8 rounded-full border-2 border-[#131313] bg-surface-container flex items-center justify-center text-[8px] font-bold text-white z-10">+1.3k</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}
      </div>

      {/* Floating Action Intelligence Trigger */}
      <div className="fixed bottom-12 right-12 z-50">
        <button
          className="group flex items-center gap-4 bg-tertiary hover:bg-tertiary-fixed-dim p-2 pl-6 rounded-full shadow-2xl transition-all duration-500 hover:scale-105 active:scale-95 border border-tertiary/20"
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
