"use client";

import { Suspense, useEffect, useState, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import AppShell from "@/components/AppShell";
import ReportMarkdown from "@/components/ReportMarkdown";
import api, { getApiErrorMessage } from "@/lib/api";
import { downloadTextFile, generateAndDownloadPdfReport } from "@/lib/workflows";
import { useProtectedPage } from "@/lib/useProtectedPage";

interface CopilotSource {
  feedback_id: string;
  score: number;
  snippet: string;
  course?: string;
  department?: string;
}

interface CopilotResponse {
  conversation_id: string;
  answer: string;
  confidence: number;
  sources: CopilotSource[];
  cache_hit: boolean;
}

interface HistoryMessage {
  role: string;
  content: string;
  confidence?: number | null;
  sources: CopilotSource[];
}

const STORAGE_KEY = "copilot_conversation_id";

function CopilotPageContent() {
  const { user } = useProtectedPage();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [question, setQuestion] = useState("");
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<HistoryMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const processedQueryRef = useRef<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved) setConversationId(saved);
  }, []);

  useEffect(() => {
    if (!user || !conversationId) return;
    api
      .get<{ conversation_id: string; messages: HistoryMessage[] }>(`/copilot/history/${conversationId}`)
      .then((response) => setMessages(response.data.messages))
      .catch(() => {});
  }, [conversationId, user]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function submitQuestion(explicitQuestion?: string) {
    const nextQuestion = (explicitQuestion ?? question).trim();
    if (!nextQuestion) return;
    setLoading(true);
    setError("");
    const userQ = nextQuestion;
    setQuestion("");

    // Optimistic UI update
    setMessages((current) => [...current, { role: "user", content: userQ, sources: [] }]);

    try {
      const response = await api.post<CopilotResponse>("/copilot/query", {
        question: userQ,
        conversation_id: conversationId,
        stream: false,
      });
      const nextId = response.data.conversation_id;
      setConversationId(nextId);
      window.localStorage.setItem(STORAGE_KEY, nextId);
      setMessages((current) => {
        // Replace optimistic update if needed or just add the assistant format
        // Re-fetch or directly push the new messages
        const prev = current.slice(0, -1);
        return [
          ...prev,
          { role: "user", content: userQ, sources: [] },
          {
            role: "assistant",
            content: response.data.answer,
            confidence: response.data.confidence,
            sources: response.data.sources,
          },
        ];
      });
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "Unable to query the copilot."));
    } finally {
      setLoading(false);
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !loading) {
      void submitQuestion();
    }
  };

  const submitQuestionRef = useRef(submitQuestion);
  submitQuestionRef.current = submitQuestion;

  const latestSources = messages.filter(m => m.role === 'assistant').at(-1)?.sources || [];
  const latestAssistant = messages.filter((message) => message.role === "assistant").at(-1);

  useEffect(() => {
    const incomingQuestion = searchParams.get("q");
    const autorun = searchParams.get("autorun") === "1";
    if (!incomingQuestion) {
      return;
    }
    if (!autorun) {
      setQuestion(incomingQuestion);
      return;
    }
    if (processedQueryRef.current === incomingQuestion || loading) {
      return;
    }
    processedQueryRef.current = incomingQuestion;
    void submitQuestionRef.current(incomingQuestion).finally(() => {
      router.replace("/copilot");
    });
  }, [loading, router, searchParams]);

  async function handleExportPdf() {
    setError("");
    try {
      await generateAndDownloadPdfReport(api, ["copilot", "risk", "dept", "sentiment"]);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "Unable to export the copilot report."));
    }
  }

  function handleGenerateProtocol() {
    if (!latestAssistant) {
      setError("Run a copilot query first so there is evidence to package into a protocol.");
      return;
    }
    const protocol = [
      "# EduFeedback Copilot Protocol",
      "",
      `Conversation ID: ${conversationId || "new"}`,
      "",
      "## Assistant Answer",
      latestAssistant.content,
      "",
      "## Evidence",
      ...(latestAssistant.sources.length
        ? latestAssistant.sources.map(
            (source, index) =>
              `${index + 1}. ${source.snippet} (${source.department || "General"} / ${source.course || "Unknown course"})`,
          )
        : ["No supporting sources were returned."]),
    ].join("\n");
    downloadTextFile("copilot-protocol.md", protocol, "text/markdown;charset=utf-8");
  }

  return (
    <AppShell active="copilot">
      <div className="relative min-h-screen py-10 px-6 lg:px-12 max-w-[1700px] mx-auto overflow-hidden">
        {/* Background Atmosphere */}
        <div className="absolute inset-0 bg-primary/5 blur-[120px] -z-10 pointer-events-none"></div>

        {/* Header Section */}
        <div className="text-center md:text-left space-y-4 mb-12">
           <h1 className="font-headline text-5xl md:text-7xl font-black tracking-tight leading-none text-white drop-shadow-lg">
             Command Your Institution.
           </h1>
           <p className="text-on-surface-variant text-xl md:text-2xl font-light">
             Natural language synthesis of 1,000,000+ student sentiment vectors.
           </p>
        </div>

        {error && (
          <div className="mb-8 rounded-2xl border border-error/30 bg-error/10 px-6 py-4 text-error font-bold tracking-wide">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 h-[75vh] min-h-[600px]">
          
          {/* Main Conversational Interface */}
          <div className="lg:col-span-8 flex flex-col h-full clay-card rounded-[3rem] overflow-hidden border border-white/10 shadow-2xl relative">
            
            {/* Header Bar */}
            <div className="bg-white/5 p-6 md:p-8 flex justify-between items-center border-b border-white/5 backdrop-blur-md z-10">
              <div className="flex items-center gap-4 md:gap-6">
                <div className="w-12 h-12 md:w-14 md:h-14 rounded-full bg-primary flex items-center justify-center intelligence-pulse shadow-[0_0_20px_rgba(173,198,255,0.4)]">
                  <span className="material-symbols-outlined text-on-primary-container text-2xl" style={{ fontVariationSettings: "'FILL' 1" }}>bolt</span>
                </div>
                <div>
                  <p className="font-bold text-lg text-white">EduIntelligence Core</p>
                  <p className="text-[10px] uppercase text-primary tracking-[0.3em] font-bold animate-pulse mt-1 drop-shadow">Deep Reasoning Active</p>
                </div>
              </div>
              <div className="hidden md:flex gap-4 items-center">
                <span className="text-[10px] font-mono text-tertiary uppercase tracking-widest bg-tertiary/10 px-3 py-1 rounded-full border border-tertiary/20">MEM: 8.4GB</span>
                <span className="material-symbols-outlined text-outline-variant cursor-pointer hover:text-white transition-colors p-2 hover:bg-white/5 rounded-full">settings_input_component</span>
              </div>
            </div>

            {/* Chat Area */}
            <div className="flex-grow p-6 md:p-10 space-y-8 overflow-y-auto custom-scrollbar relative z-0">
               {messages.length === 0 ? (
                 <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-8">
                   <span className="material-symbols-outlined text-6xl text-primary/20 mb-4 animate-pulse">forum</span>
                   <p className="text-on-surface-variant text-lg font-light max-w-md">Start with a question about risk, departments, faculty, or sentiment patterns.</p>
                 </div>
               ) : (
                 messages.map((message, index) => (
                   <div key={`${message.role}-${index}`} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start gap-4 md:gap-6'} w-full animate-in fade-in slide-in-from-bottom-4 duration-500`}>
                     
                     {message.role === 'assistant' && (
                        <div className="w-10 h-10 rounded-full bg-tertiary/20 flex items-center justify-center flex-shrink-0 border border-tertiary/30 shadow-[0_0_15px_rgba(220,184,255,0.15)] mt-2 hover:scale-110 transition-transform">
                          <span className="material-symbols-outlined text-tertiary text-lg">auto_awesome</span>
                        </div>
                     )}

                     <div className={`p-6 rounded-3xl max-w-[85%] md:max-w-2xl text-base md:text-lg leading-relaxed shadow-lg ${
                       message.role === 'user' 
                         ? "bg-gradient-to-br from-primary/20 to-primary/5 rounded-tr-none text-white border border-primary/20" 
                         : "bg-surface-container-highest/60 backdrop-blur-md rounded-tl-none border border-white/5 text-slate-200"
                     }`}>
                       {message.role === 'assistant' && message.confidence ? (
                          <div className="flex justify-between items-center mb-4 border-b border-white/5 pb-2">
                            <span className="text-[10px] font-mono uppercase tracking-widest text-outline">Synthesis Complete</span>
                            <span className="text-[10px] font-mono uppercase tracking-widest text-tertiary">
                               Confidence {(message.confidence * 100).toFixed(0)}%
                            </span>
                          </div>
                       ) : null}
                       
                       {message.role === "assistant" ? (
                         <ReportMarkdown content={message.content} />
                       ) : (
                         <div className="whitespace-pre-wrap">{message.content}</div>
                       )}
                       
                       {message.role === 'assistant' && (
                         <div className="flex flex-wrap gap-3 mt-6 pt-4 border-t border-white/5">
                           <button
                             className="px-4 py-2 bg-primary/10 rounded-full border border-primary/20 text-[10px] font-bold tracking-widest uppercase text-primary hover:bg-primary/20 transition-all flex items-center gap-2"
                             onClick={handleGenerateProtocol}
                             type="button"
                           >
                              <span className="material-symbols-outlined text-sm">build</span> Generate Protocol
                           </button>
                           <button
                             className="px-4 py-2 bg-white/5 rounded-full border border-white/10 text-[10px] font-bold tracking-widest uppercase text-on-surface-variant hover:text-white transition-all flex items-center gap-2"
                             onClick={() => void handleExportPdf()}
                             type="button"
                           >
                              <span className="material-symbols-outlined text-sm">download</span> Export PDF
                           </button>
                         </div>
                       )}
                     </div>
                   </div>
                 ))
               )}
               {loading && (
                 <div className="flex justify-start gap-6 animate-in fade-in">
                    <div className="w-10 h-10 rounded-full bg-tertiary/20 flex items-center justify-center flex-shrink-0 border border-tertiary/30 animate-pulse">
                      <span className="material-symbols-outlined text-tertiary text-lg">auto_awesome</span>
                    </div>
                    <div className="bg-surface-container-highest/60 rounded-3xl rounded-tl-none border border-white/5 p-6 flex items-center gap-2">
                       <span className="w-2 h-2 rounded-full bg-tertiary animate-bounce"></span>
                       <span className="w-2 h-2 rounded-full bg-tertiary animate-bounce delay-75"></span>
                       <span className="w-2 h-2 rounded-full bg-tertiary animate-bounce delay-150"></span>
                    </div>
                 </div>
               )}
               <div ref={messagesEndRef} />
            </div>

            {/* Input Area */}
            <div className="p-6 md:p-8 bg-black/40 border-t border-white/10 flex items-center gap-4 md:gap-6 backdrop-blur-xl z-10">
              <input
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={handleKeyDown}
                className="flex-grow bg-white/5 border border-white/10 rounded-full px-6 md:px-10 py-5 md:py-6 focus:ring-2 focus:ring-primary/40 focus:border-primary text-base md:text-lg placeholder:text-white/20 transition-all outline-none text-white shadow-inner"
                placeholder={loading ? "Synthesizing response..." : "Query the institutional consciousness..."}
                disabled={loading}
              />
              <button
                onClick={() => void submitQuestion()}
                disabled={loading || !question.trim()}
                className="w-14 h-14 md:w-16 md:h-16 rounded-full bg-primary flex items-center justify-center text-on-primary shadow-[0_10px_30px_rgba(173,198,255,0.3)] hover:scale-110 transition-transform disabled:opacity-50 disabled:hover:scale-100 disabled:cursor-not-allowed shrink-0"
              >
                <span className="material-symbols-outlined text-2xl md:text-3xl ml-1">send</span>
              </button>
            </div>
          </div>

          {/* Contextual Evidence Sidebar */}
          <div className="lg:col-span-4 flex flex-col h-full bg-surface-container-lowest/60 backdrop-blur-2xl rounded-3xl p-6 md:p-8 border border-white/5 shadow-2xl overflow-y-auto custom-scrollbar">
            <h3 className="font-headline text-xs uppercase tracking-[0.25em] text-outline-variant font-bold mb-8 flex items-center gap-3">
               <span className="material-symbols-outlined text-primary">data_object</span> Retained Evidence
            </h3>
            
            <div className="space-y-4">
              {latestSources.length > 0 ? (
                latestSources.map((source, idx) => (
                  <div key={`${source.feedback_id}-${idx}`} className="clay-surface rounded-2xl p-5 border border-white/5 hover:border-primary/20 transition-colors group">
                    <div className="flex justify-between items-start mb-3">
                       <span className="text-[10px] uppercase tracking-[0.2em] font-bold text-tertiary bg-tertiary/10 px-2 py-1 rounded">
                         Sim: {(source.score * 100).toFixed(1)}%
                       </span>
                       <span className="material-symbols-outlined text-outline-variant text-sm group-hover:text-primary transition-colors">link</span>
                    </div>
                    <p className="text-sm leading-relaxed text-slate-300 italic mb-4">
                      &quot;{source.snippet}&quot;
                    </p>
                    <div className="pt-3 border-t border-white/5 flex flex-wrap gap-2 text-[10px] font-mono uppercase tracking-widest text-outline-variant">
                       {source.department && <span className="bg-black/40 px-2 py-1 rounded truncate max-w-full">{source.department}</span>}
                       {source.course && <span className="bg-black/40 px-2 py-1 rounded truncate max-w-full">{source.course}</span>}
                    </div>
                  </div>
                ))
              ) : (
                <div className="flex flex-col items-center justify-center h-48 text-center border border-dashed border-white/10 rounded-2xl p-6">
                  <span className="material-symbols-outlined text-outline/30 text-4xl mb-3">source</span>
                  <p className="text-sm text-outline-variant font-light">
                    Retrieved evidence snippets will materialize here during active queries.
                  </p>
                </div>
              )}
            </div>
            
            {/* Context Metrics Dummy */}
            <div className="mt-auto pt-8 border-t border-white/5">
                <div className="grid grid-cols-2 gap-4">
                   <div className="bg-black/30 rounded-xl p-4 border border-white/5">
                      <div className="text-[9px] uppercase tracking-widest text-outline font-bold mb-1">Vector DB</div>
                      <div className="text-lg font-mono text-primary">Connected</div>
                   </div>
                   <div className="bg-black/30 rounded-xl p-4 border border-white/5">
                      <div className="text-[9px] uppercase tracking-widest text-outline font-bold mb-1">Retrieval Latency</div>
                      <div className="text-lg font-mono text-tertiary">24ms</div>
                   </div>
                </div>
            </div>
          </div>

        </div>
      </div>
    </AppShell>
  );
}

export default function CopilotPage() {
  return (
    <Suspense
      fallback={
        <AppShell active="copilot">
          <div className="mx-auto flex min-h-[70vh] max-w-[1400px] items-center justify-center px-6 py-12 text-sm font-bold uppercase tracking-[0.24em] text-outline-variant">
            Initializing evidence copilot...
          </div>
        </AppShell>
      }
    >
      <CopilotPageContent />
    </Suspense>
  );
}
