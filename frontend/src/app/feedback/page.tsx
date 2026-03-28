"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import AppShell from "@/components/AppShell";
import api, { getApiErrorMessage } from "@/lib/api";
import { downloadRowsAsCsv } from "@/lib/workflows";
import { useProtectedPage } from "@/lib/useProtectedPage";

interface FeedbackItem {
  id: string;
  student: string | null;
  faculty: string | null;
  department: string | null;
  sentiment: string;
  emotion: string;
  score: number | null;
  date: string;
  text: string;
  topics: string[];
}

interface FeedbackResponse {
  items: FeedbackItem[];
  total: number;
  page: number;
  page_size: number;
  sentiment_options: string[];
  department_options: string[];
  word_cloud: Array<{ text: string; size: number }>;
  clusters: Array<{ label: string; count: number; color: string }>;
  stats: {
    totalRecords: number;
    avgScore: number;
    positive: number;
    negative: number;
  };
}

interface ReviewAnalysisResponse {
  sentiment_label: string;
  sentiment_score: number;
  emotion_label: string;
  emotion_score: number;
  topics: string[];
  estimated_teacher_rating: number;
  faculty_baseline_score: number | null;
  faculty_delta: number;
  department_satisfaction: number | null;
  risk_flag: string;
  saved: boolean;
  feedback_id: string | null;
  updated_overview: { feedback_volume: number; risk_score: number };
  simulation: {
    faculty_after: number | null;
    faculty_shift: number;
    department_after: number | null;
    department_shift: number;
    risk_after: number;
    risk_shift: number;
  };
  narrative: string;
  similar_reviews: Array<{
    feedback_id: string;
    score: number;
    snippet: string;
    course?: string | null;
    department?: string | null;
    faculty?: string | null;
  }>;
}

interface FacultyDirectoryItem {
  id: string;
  name: string;
  department: string;
  score: number;
  sentiment: number;
  learningScore?: number;
  bestMonth?: string;
  bestWindow?: string;
}

function FeedbackPageContent() {
  const { user } = useProtectedPage();
  const searchParams = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState<FeedbackResponse | null>(null);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewMessage, setReviewMessage] = useState("");
  const [reviewResult, setReviewResult] = useState<ReviewAnalysisResponse | null>(null);
  const [facultyDirectory, setFacultyDirectory] = useState<FacultyDirectoryItem[]>([]);
  const [searchInput, setSearchInput] = useState("");
  const analyzerRef = useRef<HTMLDivElement | null>(null);
  const [filters, setFilters] = useState({
    page: 1,
    page_size: 10,
    sentiment: "All",
    department: "All",
    search: "",
  });
  const [reviewForm, setReviewForm] = useState({
    feedback_text: "",
    faculty: "",
    department: "",
    course: "",
    rating: "",
  });

  async function loadFeedback() {
    try {
      setError("");
      const params = new URLSearchParams();
      params.set("page", String(filters.page));
      params.set("page_size", String(filters.page_size));
      if (filters.sentiment && filters.sentiment !== "All") params.set("sentiment", filters.sentiment);
      if (filters.department && filters.department !== "All") params.set("department", filters.department);
      if (filters.search.trim()) params.set("search", filters.search.trim());

      const response = await api.get<FeedbackResponse>(`/feedback?${params.toString()}`);
      setFeedback(response.data);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "Unable to load feedback records."));
    } finally {
      setLoading(false);
    }
  }

  const loadFeedbackRef = useRef(loadFeedback);
  loadFeedbackRef.current = loadFeedback;

  useEffect(() => {
    const incomingSearch = searchParams.get("search") || "";
    setSearchInput(incomingSearch);
    if (filters.search === incomingSearch) {
      return;
    }
    setLoading(true);
    setFilters((current) => ({
      ...current,
      page: 1,
      search: incomingSearch,
    }));
  }, [filters.search, searchParams]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      if (filters.search === searchInput) {
        return;
      }
      setLoading(true);
      setFilters((current) => ({
        ...current,
        page: 1,
        search: searchInput,
      }));
    }, 250);
    return () => window.clearTimeout(handle);
  }, [filters.search, searchInput]);

  useEffect(() => {
    if (!user) return;
    void loadFeedbackRef.current();
  }, [filters, user]);

  useEffect(() => {
    if (!user) return;
    api
      .get<{ items: FacultyDirectoryItem[] }>("/analytics/faculty")
      .then((response) => setFacultyDirectory(response.data.items || []))
      .catch(() => {});
  }, [user]);

  function updateFilter<K extends keyof typeof filters>(key: K, value: (typeof filters)[K]) {
    setLoading(true);
    setFilters((current) => ({
      ...current,
      [key]: value,
      page: key === "page" ? Number(value) : 1,
    }));
  }

  const facultySuggestions = useMemo(() => {
    const query = reviewForm.faculty.trim().toLowerCase();
    if (!query) {
      return [];
    }
    const tokens = query.split(/\s+/).filter(Boolean);
    return facultyDirectory
      .map((item) => {
        const lowerName = item.name.toLowerCase();
        const nameTokens = lowerName.split(/\s+/);
        let rank = 0;
        if (lowerName === query) rank += 10;
        if (lowerName.startsWith(query)) rank += 8;
        if (nameTokens.some((token) => token.startsWith(query))) rank += 6;
        if (lowerName.includes(query)) rank += 4;
        if (tokens.length > 1 && tokens.every((token) => lowerName.includes(token))) rank += 5;
        return { ...item, rank };
      })
      .filter((item) => item.rank > 0)
      .sort((left, right) => right.rank - left.rank || right.score - left.score)
      .slice(0, 5);
  }, [facultyDirectory, reviewForm.faculty]);

  const exactFacultyMatch = useMemo(() => {
    const query = reviewForm.faculty.trim().toLowerCase();
    if (!query) {
      return null;
    }
    return facultyDirectory.find((item) => item.name.toLowerCase() === query) || null;
  }, [facultyDirectory, reviewForm.faculty]);

  // Pre-defined classes for word cloud sizes similar to HTML
  const sizeClasses = ["text-sm", "text-lg", "text-xl", "text-2xl", "text-3xl", "text-4xl"];
  const colorClasses = ["text-primary", "text-tertiary", "text-on-surface", "text-primary-container", "text-tertiary-container"];
  const clusterNodes = useMemo(
    () =>
      (feedback?.clusters || []).slice(0, 4).map((cluster, index) => ({
        ...cluster,
        size: 74 + cluster.count * 0.7,
        left: [20, 70, 34, 76][index] ?? 50,
        top: [24, 34, 68, 74][index] ?? 50,
      })),
    [feedback],
  );

  async function runReviewAnalysis(submit: boolean) {
    const trimmedFeedback = reviewForm.feedback_text.trim();
    if (!trimmedFeedback) {
      setReviewMessage("Add a teacher review before running the live analysis.");
      return;
    }
    if (trimmedFeedback.length < 3) {
      setReviewMessage("Enter at least 3 characters so the live review can be analyzed.");
      return;
    }
    if (reviewForm.rating && (Number(reviewForm.rating) < 1 || Number(reviewForm.rating) > 5)) {
      setReviewMessage("Rating must stay between 1 and 5.");
      return;
    }

    setReviewBusy(true);
    setError("");
    setReviewMessage("");
    try {
      const matchedFaculty = exactFacultyMatch;
      const response = await api.post<ReviewAnalysisResponse>("/feedback/analyze", {
        ...reviewForm,
        department: reviewForm.department || matchedFaculty?.department || "",
        rating: reviewForm.rating ? Number(reviewForm.rating) : null,
        submit,
      });
      setReviewResult(response.data);
      if (submit) {
        setReviewMessage("Live review saved. Analytics and retrieval evidence have been refreshed.");
        setReviewForm({
          feedback_text: "",
          faculty: "",
          department: "",
          course: "",
          rating: "",
        });
        setLoading(true);
        await loadFeedback();
      } else {
        setReviewMessage("Live review analyzed successfully.");
      }
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "Unable to analyze the live review."));
    } finally {
      setReviewBusy(false);
    }
  }

  function handleExportCurrentPage() {
    const rows = (feedback?.items || []).map((item) => ({
      sentiment: item.sentiment,
      emotion: item.emotion,
      department: item.department || "",
      faculty: item.faculty || "",
      topic: item.topics[0] || "",
      score: item.score ?? "",
      date: item.date,
      text: item.text,
    }));
    downloadRowsAsCsv("feedback-intelligence.csv", rows);
  }

  function handleResetFilters() {
    setLoading(true);
    setFilters({
      page: 1,
      page_size: 10,
      sentiment: "All",
      department: "All",
      search: "",
    });
  }

  function handleExecuteIntelligence() {
    analyzerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <AppShell active="feedback">
      <div className="max-w-[1600px] mx-auto px-6 py-6 lg:px-12 lg:py-12 relative z-10 flex flex-col min-h-[90vh]">
        {/* Smart Filter Ribbon (Hero Section Alternative) */}
        <section className="mb-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-6">
            <h1 className="font-headline font-extrabold tracking-tighter text-4xl text-on-surface">
              Feedback <span className="text-primary-fixed-dim">Intelligence.</span>
            </h1>
            <div className="flex gap-4">
              <div className="px-6 py-2 clay-surface rounded-full flex flex-row items-center gap-4 border border-white/5">
                <span className="text-[10px] uppercase tracking-widest text-neutral-500 font-bold">Total Index</span>
                <span className="font-headline font-black text-primary">{feedback?.total ?? "--"}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 bg-surface-container-low/30 p-4 rounded-xl border border-white/5 backdrop-blur-md shadow-xl">
            <label className="flex items-center gap-2 bg-surface-container-highest/40 px-4 py-2 rounded-full border border-white/5 hover:border-primary/30 transition-all cursor-pointer">
              <span className="text-[10px] uppercase tracking-widest text-outline font-bold">Dept</span>
              <select value={filters.department} onChange={(event) => updateFilter("department", event.target.value)} className="bg-transparent border-none text-sm font-medium focus:ring-0 p-0 pr-6 w-32 outline-none appearance-none cursor-pointer overflow-hidden text-ellipsis whitespace-nowrap">
                {(feedback?.department_options || ["All"]).map((option) => (
                  <option key={option} style={{ backgroundColor: "#111111", color: "#f5f5f5" }} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>
            
            <label className="flex items-center gap-2 bg-surface-container-highest/40 px-4 py-2 rounded-full border border-white/5 hover:border-primary/30 transition-all cursor-pointer">
              <span className="text-[10px] uppercase tracking-widest text-outline font-bold">Sentiment</span>
              <select value={filters.sentiment} onChange={(event) => updateFilter("sentiment", event.target.value)} className="bg-transparent border-none text-sm font-medium focus:ring-0 p-0 pr-6 w-32 outline-none appearance-none cursor-pointer">
                {(feedback?.sentiment_options || ["All"]).map((option) => (
                  <option key={option} style={{ backgroundColor: "#111111", color: "#f5f5f5" }} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex items-center gap-2 bg-surface-container-highest/40 px-4 py-2 rounded-full border border-white/5 hover:border-primary/30 transition-all flex-1 min-w-[200px]">
              <span className="material-symbols-outlined text-sm text-outline">search</span>
              <input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} className="bg-transparent border-none outline-none text-sm font-medium w-full focus:ring-0 p-0" placeholder="Search vectors..." />
            </div>
            
            <button
              className="bg-primary text-on-primary-fixed px-6 py-2.5 rounded-full font-headline font-bold text-sm shadow-[0_4px_15px_rgba(173,198,255,0.3)] hover:shadow-[0_4px_25px_rgba(173,198,255,0.5)] transition-all ml-auto mt-2 md:mt-0"
              onClick={handleExecuteIntelligence}
              type="button"
            >
              Execute Intelligence
            </button>
          </div>
        </section>

        {error && (
          <div className="mb-6 rounded-[2rem] border border-error/30 bg-error/10 px-6 py-4 text-error font-headline">
            {error}
          </div>
        )}

        <div className="flex-1 grid grid-cols-12 gap-6 pb-12">
          {/* Main Intelligence Table Section */}
          <section className="col-span-12 lg:col-span-8 flex flex-col bg-surface-container-low rounded-xl border border-white/5 shadow-2xl relative overflow-hidden">
            <div className="p-6 flex items-center justify-between bg-surface-container-high/30 z-10 border-b border-white/5">
              <h2 className="font-headline text-xl font-bold tracking-tight flex items-center gap-3">
                <span className="w-2 h-8 bg-tertiary rounded-full"></span>
                Feedback Intelligence Feed
              </h2>
              <div className="flex items-center gap-3">
                <span className="text-xs text-outline font-medium">Showing {loading ? "..." : (feedback?.items.length || 0)} Critical Insights</span>
                <div className="flex gap-1">
                  <button className="p-1 text-outline hover:text-white transition-colors" onClick={handleExportCurrentPage} type="button"><span className="material-symbols-outlined text-xl">download</span></button>
                  <button className="p-1 text-outline hover:text-white transition-colors" onClick={handleResetFilters} type="button"><span className="material-symbols-outlined text-xl">restart_alt</span></button>
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-x-auto relative z-10">
              <table className="w-full text-left border-collapse min-w-[600px]">
                <thead className="bg-surface-container-lowest/80 backdrop-blur-sm border-b border-white/5">
                  <tr>
                    <th className="p-4 text-[10px] uppercase tracking-widest text-outline font-black sticky top-0 bg-surface-container-lowest/90 backdrop-blur z-20">Feedback Snippet</th>
                    <th className="p-4 text-[10px] uppercase tracking-widest text-outline font-black text-center sticky top-0 bg-surface-container-lowest/90 backdrop-blur z-20">Sentiment</th>
                    <th className="p-4 text-[10px] uppercase tracking-widest text-outline font-black text-center sticky top-0 bg-surface-container-lowest/90 backdrop-blur z-20">Emotion</th>
                    <th className="p-4 text-[10px] uppercase tracking-widest text-outline font-black sticky top-0 bg-surface-container-lowest/90 backdrop-blur z-20">Topic</th>
                    <th className="p-4 text-[10px] uppercase tracking-widest text-outline font-black text-right sticky top-0 bg-surface-container-lowest/90 backdrop-blur z-20">Impact</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {(feedback?.items || []).map((item) => {
                    const isPositive = item.sentiment.toLowerCase() === 'positive';
                    const isNegative = item.sentiment.toLowerCase() === 'negative';
                    const colorScoreClass = isPositive ? 'text-primary' : isNegative ? 'text-error' : 'text-amber-400';
                    const bgScoreClass = isPositive ? 'bg-primary' : isNegative ? 'bg-error' : 'bg-amber-400';
                    const pillClass = isPositive ? 'bg-primary/20 text-primary' : isNegative ? 'bg-error-container/20 text-error' : 'bg-amber-400/20 text-amber-400';
                    const magnitude = item.score ? Math.abs(item.score * 10) : 5;
                    const impactClass = isNegative ? 'bg-error text-on-error' : isPositive ? 'bg-secondary-container text-outline' : 'bg-secondary-container text-outline';
                    
                    return (
                      <tr key={item.id} className="hover:bg-white/5 transition-colors group cursor-default">
                        <td className="p-4 max-w-md">
                          <p className="text-sm leading-relaxed text-on-surface line-clamp-2">&quot;{item.text}&quot;</p>
                          <div className="mt-2 text-[10px] font-bold text-neutral-500 uppercase tracking-widest flex items-center gap-2">
                            <span>{item.department || "General"}</span>
                            {item.faculty && <>&bull; <span className="text-primary-fixed-dim bg-primary/10 px-1 rounded">{item.faculty}</span></>}
                          </div>
                        </td>
                        <td className="p-4 text-center">
                          <div className="inline-flex flex-col items-center">
                            <span className={`text-xs font-bold ${colorScoreClass}`}>{item.score?.toFixed(2) ?? "--"}</span>
                            <div className="w-12 h-1 bg-surface-container-highest rounded-full overflow-hidden mt-1">
                              <div className={`h-full ${bgScoreClass}`} style={{ width: `${Math.min(100, Math.max(0, (item.score ?? 0) * 100))}%` }}></div>
                            </div>
                          </div>
                        </td>
                        <td className="p-4 text-center">
                          <span className={`${pillClass} text-[10px] px-2 py-1 rounded-md font-bold uppercase tracking-wider`}>{item.emotion}</span>
                        </td>
                        <td className="p-4">
                          <div className="flex items-center gap-2">
                            <span className="material-symbols-outlined text-sm text-tertiary">data_object</span>
                            <span className="text-xs font-medium text-on-surface-variant truncate max-w-[100px]">{item.topics[0] || "General"}</span>
                          </div>
                        </td>
                        <td className="p-4 text-right">
                          <span className={`text-[10px] font-black py-1 px-3 rounded-full ${impactClass}`}>{magnitude > 7 ? 'HIGH' : magnitude < 3 ? 'LOW' : 'MEDIUM'}</span>
                        </td>
                      </tr>
                    );
                  })}
                  {!loading && !feedback?.items.length ? (
                    <tr><td colSpan={5} className="py-16 text-center text-on-surface-variant italic">No feedback met the current correlation criteria.</td></tr>
                  ) : null}
                </tbody>
              </table>
            </div>

            {feedback && (
              <div className="p-4 border-t border-white/5 flex items-center justify-between bg-surface-container-lowest/50 z-10 text-xs font-bold text-outline uppercase tracking-widest">
                <div>Page {feedback.page} &bull; {Math.max(1, Math.ceil(feedback.total / feedback.page_size))}</div>
                <div className="flex gap-2">
                  <button onClick={() => updateFilter("page", Math.max(1, filters.page - 1))} disabled={filters.page <= 1} className="px-4 py-1.5 rounded-full border border-white/10 hover:bg-white/5 disabled:opacity-30 disabled:hover:bg-transparent transition-colors">Prev</button>
                  <button onClick={() => updateFilter("page", Math.min(Math.ceil(feedback.total / feedback.page_size), filters.page + 1))} disabled={filters.page >= Math.ceil(feedback.total / feedback.page_size)} className="px-4 py-1.5 rounded-full border border-white/10 hover:bg-white/5 disabled:opacity-30 disabled:hover:bg-transparent transition-colors">Next</button>
                </div>
              </div>
            )}
          </section>

          {/* Right Panel (Contextual) */}
          <aside className="col-span-12 lg:col-span-4 flex flex-col gap-6">
            <div ref={analyzerRef} className="clay-card rounded-xl p-6 border border-white/5 shadow-xl">
              <div className="flex items-center justify-between mb-5 gap-4">
                <div>
                  <h3 className="font-headline text-sm font-bold uppercase tracking-widest text-outline">Live Review Intake</h3>
                  <p className="text-xs text-on-surface-variant mt-2">Analyze a teacher review instantly, then optionally save it into the live feedback corpus.</p>
                </div>
                <span className="material-symbols-outlined text-primary">rate_review</span>
              </div>

              <div className="space-y-3">
                <textarea
                  className="min-h-28 w-full rounded-2xl border border-white/10 bg-black/20 px-4 py-3 text-sm outline-none transition focus:border-primary/40 focus:ring-2 focus:ring-primary/20"
                  onChange={(event) => setReviewForm((current) => ({ ...current, feedback_text: event.target.value }))}
                  placeholder="Paste a student review about a teacher, course, or classroom experience..."
                  value={reviewForm.feedback_text}
                />
                <div className="space-y-3">
                  <div className="space-y-2">
                    <input
                      className="w-full rounded-full border border-white/10 bg-black/20 px-4 py-2.5 text-sm outline-none transition focus:border-primary/40"
                      onChange={(event) => setReviewForm((current) => ({ ...current, faculty: event.target.value }))}
                      placeholder="Faculty"
                      value={reviewForm.faculty}
                    />
                    {reviewForm.faculty.trim() ? (
                      <div className="rounded-2xl border border-white/10 bg-[#111111]/95 p-2 shadow-2xl backdrop-blur-xl">
                        {facultySuggestions.length ? (
                          <div className="max-h-48 space-y-1 overflow-y-auto pr-1">
                            {facultySuggestions.map((item) => (
                              <button
                                key={item.id}
                                className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition-colors hover:bg-white/5"
                                onClick={() =>
                                  setReviewForm((current) => ({
                                    ...current,
                                    faculty: item.name,
                                    department: current.department || item.department,
                                  }))
                                }
                                type="button"
                              >
                                <div>
                                  <div className="text-sm font-bold text-white">{item.name}</div>
                                  <div className="text-[10px] font-bold uppercase tracking-widest text-primary-fixed-dim">{item.department}</div>
                                </div>
                                <div className="text-right">
                                  <div className="text-[10px] font-bold uppercase tracking-widest text-tertiary">Learn {item.learningScore?.toFixed(0) ?? "--"}</div>
                                  <div className="text-[10px] text-neutral-500">{item.bestMonth || item.bestWindow || "Current cycle"}</div>
                                </div>
                              </button>
                            ))}
                          </div>
                        ) : null}
                        {!exactFacultyMatch ? (
                          <div className="rounded-xl border border-dashed border-primary/20 bg-primary/5 px-3 py-2 text-[10px] font-bold uppercase tracking-widest text-primary">
                            New faculty will be registered with this name.
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    className="rounded-full border border-white/10 bg-black/20 px-4 py-2.5 text-sm outline-none transition focus:border-primary/40"
                    onChange={(event) => setReviewForm((current) => ({ ...current, department: event.target.value }))}
                    placeholder="Department"
                    value={reviewForm.department}
                  />
                  <input
                    className="rounded-full border border-white/10 bg-black/20 px-4 py-2.5 text-sm outline-none transition focus:border-primary/40"
                    onChange={(event) => setReviewForm((current) => ({ ...current, course: event.target.value }))}
                    placeholder="Course"
                    value={reviewForm.course}
                  />
                  <input
                    className="rounded-full border border-white/10 bg-black/20 px-4 py-2.5 text-sm outline-none transition focus:border-primary/40"
                    max="5"
                    min="1"
                    onChange={(event) => setReviewForm((current) => ({ ...current, rating: event.target.value }))}
                    placeholder="Rating 1-5"
                    type="number"
                    value={reviewForm.rating}
                  />
                  </div>
                </div>
                <div className="flex gap-3">
                  <button
                    className="flex-1 rounded-full bg-primary px-4 py-3 text-xs font-bold uppercase tracking-widest text-on-primary-fixed disabled:opacity-50"
                    disabled={reviewBusy}
                    onClick={() => void runReviewAnalysis(false)}
                    type="button"
                  >
                    {reviewBusy ? "Analyzing..." : "Analyze Review"}
                  </button>
                  <button
                    className="flex-1 rounded-full border border-white/10 bg-white/5 px-4 py-3 text-xs font-bold uppercase tracking-widest text-white disabled:opacity-50"
                    disabled={reviewBusy}
                    onClick={() => void runReviewAnalysis(true)}
                    type="button"
                  >
                    Save to Dataset
                  </button>
                </div>
              </div>

              {reviewMessage ? (
                <div className="mt-4 rounded-2xl border border-primary/20 bg-primary/10 px-4 py-3 text-xs font-semibold text-primary">
                  {reviewMessage}
                </div>
              ) : null}

              {reviewResult ? (
                <div className="mt-5 space-y-4 rounded-2xl border border-white/5 bg-black/20 p-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-2xl bg-white/5 p-4">
                      <div className="text-[10px] font-bold uppercase tracking-widest text-outline">Sentiment</div>
                      <div className="mt-2 text-lg font-black text-primary">{reviewResult.sentiment_label}</div>
                      <div className="text-xs text-on-surface-variant">Score {(reviewResult.sentiment_score * 100).toFixed(0)}%</div>
                    </div>
                    <div className="rounded-2xl bg-white/5 p-4">
                      <div className="text-[10px] font-bold uppercase tracking-widest text-outline">Teacher Rating</div>
                      <div className="mt-2 text-lg font-black text-tertiary">{reviewResult.estimated_teacher_rating}/10</div>
                      <div className="text-xs text-on-surface-variant">Risk {reviewResult.risk_flag}</div>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="rounded-2xl bg-white/5 p-3">
                      <div className="text-[10px] font-bold uppercase tracking-widest text-outline">Emotion</div>
                      <div className="mt-2 text-sm font-bold">{reviewResult.emotion_label}</div>
                    </div>
                    <div className="rounded-2xl bg-white/5 p-3">
                      <div className="text-[10px] font-bold uppercase tracking-widest text-outline">Baseline</div>
                      <div className="mt-2 text-sm font-bold">{reviewResult.faculty_baseline_score?.toFixed(1) ?? "--"}</div>
                    </div>
                    <div className="rounded-2xl bg-white/5 p-3">
                      <div className="text-[10px] font-bold uppercase tracking-widest text-outline">Delta</div>
                      <div className="mt-2 text-sm font-bold">{reviewResult.faculty_delta > 0 ? "+" : ""}{reviewResult.faculty_delta.toFixed(1)}</div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {reviewResult.topics.map((topic) => (
                      <span key={topic} className="rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-primary">
                        {topic}
                      </span>
                    ))}
                  </div>
                  <div className="rounded-2xl border border-white/5 bg-white/5 p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <div className="text-[10px] font-bold uppercase tracking-widest text-outline">Simulation Preview</div>
                      <div className="text-[10px] font-bold uppercase tracking-widest text-tertiary">Before / After</div>
                    </div>
                    <div className="grid grid-cols-1 gap-3 text-center sm:grid-cols-3">
                      <div className="rounded-2xl bg-black/20 p-3">
                        <div className="text-[10px] font-bold uppercase tracking-widest text-outline">Faculty</div>
                        <div className="mt-2 text-sm font-black text-primary">
                          {reviewResult.faculty_baseline_score?.toFixed(1) ?? "--"} -&gt; {reviewResult.simulation.faculty_after?.toFixed(1) ?? "--"}
                        </div>
                      </div>
                      <div className="rounded-2xl bg-black/20 p-3">
                        <div className="text-[10px] font-bold uppercase tracking-widest text-outline">Department</div>
                        <div className="mt-2 text-sm font-black text-tertiary">
                          {reviewResult.department_satisfaction?.toFixed(1) ?? "--"} -&gt; {reviewResult.simulation.department_after?.toFixed(1) ?? "--"}
                        </div>
                      </div>
                      <div className="rounded-2xl bg-black/20 p-3">
                        <div className="text-[10px] font-bold uppercase tracking-widest text-outline">Risk</div>
                        <div className="mt-2 text-sm font-black text-white">
                          {reviewResult.updated_overview.risk_score.toFixed(1)} -&gt; {reviewResult.simulation.risk_after.toFixed(1)}
                        </div>
                      </div>
                    </div>
                  </div>
                  <p className="text-sm leading-relaxed text-on-surface-variant">{reviewResult.narrative}</p>
                  <div className="rounded-2xl border border-white/5 bg-white/5 p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <div className="text-[10px] font-bold uppercase tracking-widest text-outline">Similar historical reviews</div>
                      <div className="text-[10px] font-bold uppercase tracking-widest text-tertiary">Vector evidence</div>
                    </div>
                    <div className="space-y-3">
                      {reviewResult.similar_reviews.map((item) => (
                        <div key={`${item.feedback_id}-${item.score}`} className="rounded-2xl bg-black/20 p-4">
                          <div className="flex items-start justify-between gap-3">
                            <p className="text-sm leading-relaxed text-slate-200">&quot;{item.snippet}&quot;</p>
                            <span className="rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-primary">
                              {(item.score * 100).toFixed(1)}%
                            </span>
                          </div>
                          <div className="mt-3 flex flex-wrap gap-2 text-[10px] font-bold uppercase tracking-widest text-outline">
                            {item.faculty ? <span className="rounded-full bg-black/30 px-2 py-1">{item.faculty}</span> : null}
                            {item.department ? <span className="rounded-full bg-black/30 px-2 py-1">{item.department}</span> : null}
                            {item.course ? <span className="rounded-full bg-black/30 px-2 py-1">{item.course}</span> : null}
                          </div>
                        </div>
                      ))}
                      {!reviewResult.similar_reviews.length ? (
                        <div className="rounded-2xl bg-black/20 px-4 py-5 text-center text-sm text-outline-variant">
                          Similar historical reviews will appear after the vector index has more matching evidence.
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>

            {/* Animated Word Cloud */}
            <div className="clay-surface rounded-xl p-6 border border-white/5 flex flex-col min-h-[250px] shadow-xl relative overflow-hidden group">
              <h3 className="font-headline text-sm font-bold uppercase tracking-widest text-outline mb-6 relative z-10">Neural Word Frequency</h3>
              <div className="flex-1 flex flex-wrap content-center justify-center gap-x-4 gap-y-3 relative z-10">
                {(feedback?.word_cloud || []).slice(0, 15).map((word, i) => {
                  const s = word.size;
                  const sizeCls = s > 30 ? sizeClasses[5] : s > 25 ? sizeClasses[4] : s > 20 ? sizeClasses[3] : s > 15 ? sizeClasses[2] : sizeClasses[1];
                  const colorCls = colorClasses[i % colorClasses.length];
                  const opacity = s < 15 ? 'opacity-70' : s > 30 ? 'opacity-100 drop-shadow-[0_0_8px_rgba(173,198,255,0.5)]' : 'opacity-90';
                  return (
                    <span key={word.text} className={`${sizeCls} ${colorCls} ${opacity} font-black font-headline hover:scale-110 transition-transform cursor-pointer`}>{word.text}</span>
                  );
                })}
              </div>
              <div className="absolute inset-0 bg-gradient-to-t from-[#131313] via-transparent to-transparent opacity-50 z-0"></div>
            </div>

            {/* Topic Cluster Visualization (Holographic Network) */}
            <div className="clay-card rounded-xl p-6 border border-white/5 flex flex-col min-h-[360px] flex-1 relative overflow-hidden shadow-xl">
              <div className="flex items-center justify-between mb-4 relative z-10">
                <h3 className="font-headline text-sm font-bold uppercase tracking-widest text-outline">Topic Clustermap</h3>
                <span className="material-symbols-outlined text-tertiary animate-pulse shadow-[0_0_10px_rgba(220,184,255,0.5)] rounded-full">hub</span>
              </div>
              <div className="flex-1 relative z-10">
                <div className="relative h-56 overflow-hidden rounded-[2rem] border border-white/5 bg-[radial-gradient(circle_at_top,#1f1f1f,#121212_72%)]">
                  <div className="absolute inset-[9%] rounded-full border border-primary/10" />
                  <div className="absolute inset-[22%] rounded-full border border-tertiary/10" />
                  <div className="absolute inset-[34%] rounded-full border border-white/5" />
                  {clusterNodes.map((node, index) => (
                    <div
                      key={node.label}
                      className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/10 text-center shadow-[0_18px_35px_rgba(0,0,0,0.35)]"
                      style={{
                        left: `${node.left}%`,
                        top: `${node.top}%`,
                        width: `${node.size}px`,
                        height: `${node.size}px`,
                        background: `radial-gradient(circle at top, ${node.color}55, #0f172a 72%)`,
                      }}
                    >
                      {index > 0 ? (
                        <div
                          className="absolute left-1/2 top-1/2 h-px -translate-y-1/2 origin-left bg-gradient-to-r from-white/20 to-transparent"
                          style={{ width: `${70 - index * 6}px`, transform: `rotate(${index * 40}deg)` }}
                        />
                      ) : null}
                      <div className="flex h-full flex-col items-center justify-center px-3">
                        <span className="text-[10px] font-black uppercase tracking-widest text-white">{node.count}%</span>
                        <span className="mt-1 line-clamp-2 text-[9px] font-bold text-white/70">{node.label}</span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-5 space-y-3">
                  {(feedback?.clusters || []).slice(0, 4).map((cluster) => (
                    <div key={cluster.label} className="rounded-lg border border-white/5 bg-surface-container-highest/60 p-3 backdrop-blur">
                      <div className="mb-2 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <span className="h-2.5 w-2.5 rounded-full shadow-[0_0_6px_currentColor]" style={{ backgroundColor: cluster.color, color: cluster.color }}></span>
                          <span className="text-sm font-bold text-on-surface">{cluster.label}</span>
                        </div>
                        <span className="rounded bg-white/5 px-2 py-0.5 text-xs font-black text-outline">{cluster.count}%</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-black/30">
                        <div className="h-full rounded-full" style={{ width: `${cluster.count}%`, backgroundColor: cluster.color }} />
                      </div>
                    </div>
                  ))}
                  {!feedback?.clusters.length ? (
                    <div className="rounded-2xl border border-white/5 bg-white/5 px-4 py-6 text-center text-sm text-on-surface-variant">
                      Topic clusters will appear once enough feedback is classified.
                    </div>
                  ) : null}
                </div>
              </div>
              
              {/* Atmospheric Background */}
              <div className="absolute -bottom-20 -right-20 w-64 h-64 bg-primary/5 rounded-full blur-[80px] z-0"></div>
              <div className="absolute top-0 right-0 w-32 h-32 bg-tertiary/5 rounded-full blur-[40px] z-0"></div>
            </div>
          </aside>
        </div>
      </div>
    </AppShell>
  );
}

export default function FeedbackPage() {
  return (
    <Suspense
      fallback={
        <AppShell active="feedback">
          <div className="mx-auto flex min-h-[70vh] max-w-[1400px] items-center justify-center px-6 py-12 text-sm font-bold uppercase tracking-[0.24em] text-outline-variant">
            Initializing feedback intelligence...
          </div>
        </AppShell>
      }
    >
      <FeedbackPageContent />
    </Suspense>
  );
}
