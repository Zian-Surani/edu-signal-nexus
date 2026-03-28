"use client";

import { motion, type Variants } from "framer-motion";
import Link from "next/link";

import Footer from "@/components/Footer";

const fadeIn: Variants = {
  hidden: { opacity: 0, y: 30 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.8, ease: [0.16, 1, 0.3, 1] as const },
  },
};

const staggerContainer: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.2, delayChildren: 0.1 },
  },
};

export default function HomePage() {
  return (
    <>
      <main className="min-h-screen overflow-hidden">
        <motion.section
          animate="visible"
          className="relative flex min-h-screen flex-col items-center justify-center overflow-x-hidden px-6 pb-10 pt-24"
          initial="hidden"
          variants={staggerContainer}
        >
          <div className="absolute inset-0 bg-[#0A0A0A] -z-10" />

          <motion.div className="relative mb-10 flex h-[320px] w-full max-w-3xl items-center justify-center" variants={fadeIn}>
            <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-32 flex items-center justify-between opacity-50 z-0">
              <div className="w-[45%] h-px bg-gradient-to-r from-transparent via-primary to-transparent animate-pulse-slow shadow-[0_0_20px_rgba(173,198,255,0.8)]" />
              <div className="w-[45%] h-px bg-gradient-to-r from-transparent via-tertiary to-transparent animate-pulse shadow-[0_0_20px_rgba(220,184,255,0.8)]" />
            </div>

            <motion.div
              animate={{ left: "120%" }}
              className="absolute top-[48%] w-48 h-[3px] -translate-y-1/2 z-0 bg-gradient-to-r from-transparent via-white to-transparent blur-[1px] shadow-[0_0_10px_#fff]"
              initial={{ left: "-20%" }}
              transition={{ repeat: Infinity, duration: 3, ease: "linear" }}
            />
            <motion.div
              animate={{ left: "130%" }}
              className="absolute top-[42%] w-[300px] h-[2px] -translate-y-1/2 z-0 bg-gradient-to-r from-transparent via-primary to-transparent blur-[1px] opacity-80 shadow-[0_0_15px_#adc6ff]"
              initial={{ left: "-30%" }}
              transition={{ repeat: Infinity, duration: 2.5, ease: "linear", delay: 1 }}
            />
            <motion.div
              animate={{ left: "120%" }}
              className="absolute top-[58%] w-32 h-[4px] -translate-y-1/2 z-0 bg-gradient-to-r from-transparent via-tertiary to-transparent blur-[2px] opacity-90 shadow-[0_0_20px_#dcb8ff]"
              initial={{ left: "-20%" }}
              transition={{ repeat: Infinity, duration: 4, ease: "linear", delay: 2 }}
            />

            <div className="group relative z-10 flex h-[240px] w-[240px] animate-float items-center justify-center md:h-[360px] md:w-[360px]">
              <div className="absolute inset-0 rounded-full border-[10px] border-dashed border-primary/20 animate-spin-slow group-hover:border-primary/50 transition-colors duration-1000" />
              <div className="absolute inset-8 rounded-full border-[4px] border-dotted border-tertiary/40 animate-reverse-spin opacity-80" />
              <div className="absolute inset-16 bg-primary/20 blur-[60px] rounded-full animate-pulse-slow group-hover:bg-primary/40 transition-colors duration-1000" />
              <span
                className="material-symbols-outlined !text-[160px] md:!text-[280px] text-primary drop-shadow-[0_0_50px_rgba(173,198,255,0.8)] group-hover:drop-shadow-[0_0_80px_rgba(173,198,255,1)] transition-all duration-700"
                style={{ fontVariationSettings: "'FILL' 1" }}
              >
                psychology
              </span>
            </div>
          </motion.div>

          <motion.div className="relative z-20 mt-10 max-w-5xl space-y-6 pb-10 text-center" variants={fadeIn}>
            <h1 className="bg-gradient-to-b from-white via-white to-white/20 bg-clip-text py-4 font-headline text-4xl font-extrabold leading-tight tracking-tighter text-transparent md:text-[6.5rem]">
              Institutional
              <br />
              Sovereignty
            </h1>
            <p className="mx-auto max-w-3xl font-body text-base font-light tracking-tight text-on-surface-variant opacity-80 md:text-xl">
              The world&apos;s first AI-driven decision engine for academic excellence.
            </p>
            <div className="flex flex-col justify-center gap-4 pt-6 md:flex-row">
              <Link
                className="group flex items-center justify-center rounded-full border border-primary bg-primary/20 px-10 py-5 text-lg font-black text-white shadow-[0_0_40px_rgba(173,198,255,0.3)] transition-all hover:scale-[1.02] hover:bg-primary/30 hover:shadow-[0_0_60px_rgba(173,198,255,0.6)] active:scale-95"
                href="/login"
              >
                Initialize System
                <span className="material-symbols-outlined ml-3 opacity-70 group-hover:opacity-100 group-hover:translate-x-1 transition-all">
                  arrow_forward
                </span>
              </Link>
            </div>
          </motion.div>
        </motion.section>

        <motion.section
          className="relative bg-surface-container-lowest px-8 py-24 md:px-24"
          initial="hidden"
          variants={staggerContainer}
          viewport={{ once: true, margin: "-100px" }}
          whileInView="visible"
        >
          <div className="flex flex-col md:flex-row items-center gap-20">
            <motion.div className="w-full md:w-1/2 relative h-[400px] clay-card rounded-3xl overflow-hidden border border-white/5" variants={fadeIn}>
              <div className="absolute inset-0 holographic-grid opacity-20" />
              <div className="absolute top-0 w-full h-1 bg-gradient-to-r from-transparent via-primary to-transparent shadow-[0_0_30px_#adc6ff]" style={{ animation: "bounce 4s infinite" }} />
              <div className="absolute inset-0 flex flex-col justify-center items-center space-y-4">
                <div className="text-primary font-mono text-sm tracking-[0.3em] animate-pulse">NEURAL_SCAN_IN_PROGRESS</div>
                <div className="text-5xl font-black font-headline tabular-nums" id="audit-count">14,282</div>
                <div className="text-on-surface/40 text-[10px] uppercase tracking-widest">Data Points Audited Per Second</div>
              </div>
            </motion.div>
            <motion.div className="w-full md:w-1/2 space-y-8" variants={fadeIn}>
              <h2 className="font-headline text-3xl font-bold leading-tight tracking-tight text-white md:text-5xl">
                Total Sentiment
                <br />
                Transparency
              </h2>
              <div className="p-8 clay-card rounded-2xl border-l-8 border-tertiary bg-white/5 backdrop-blur-md">
                <p className="text-xl text-tertiary font-medium italic leading-relaxed">
                  &quot;Bridging the gap between institutional policy and student reality through real-time emotional synthesis.&quot;
                </p>
              </div>
            </motion.div>
          </div>
        </motion.section>

        <motion.section
          className="relative bg-surface-container-low px-8 py-24"
          initial="hidden"
          variants={staggerContainer}
          viewport={{ once: true, margin: "-100px" }}
          whileInView="visible"
        >
          <div className="absolute top-0 left-0 w-full h-32 bg-gradient-to-b from-surface-container-lowest to-transparent" />
          <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-8 relative">
            <motion.div className="clay-card p-10 rounded-3xl space-y-8 relative overflow-hidden group hover:scale-[1.02] transition-transform" variants={fadeIn}>
              <div className="flex justify-between items-center">
                <span className="text-on-surface/40 font-label text-xs uppercase tracking-[0.2em]">Satisfaction Index</span>
                <span className="w-2 h-2 rounded-full bg-primary animate-ping" />
              </div>
              <div className="text-5xl font-headline font-black text-white glow-tail">84.2%</div>
              <div className="w-full h-16 bg-black/40 rounded-xl relative overflow-hidden">
                <svg className="absolute inset-0 w-full h-full" viewBox="0 0 100 28">
                  <path className="animate-glow-line" d="M0 15 Q 25 5, 50 18 T 100 8" fill="none" stroke="#adc6ff" strokeWidth="2" />
                  <circle className="animate-pulse" cx="100" cy="8" fill="#adc6ff" r="1.5" />
                </svg>
              </div>
            </motion.div>

            <motion.div className="clay-card p-10 rounded-3xl space-y-8 relative overflow-hidden group hover:scale-[1.02] transition-transform" variants={fadeIn}>
              <div className="flex justify-between items-center">
                <span className="text-on-surface/40 font-label text-xs uppercase tracking-[0.2em]">Quality Score</span>
                <span className="material-symbols-outlined text-tertiary text-sm">bolt</span>
              </div>
              <div className="text-5xl font-headline font-black text-white glow-tail">
                9.1<span className="text-2xl opacity-30">/10</span>
              </div>
              <div className="w-full h-16 bg-black/40 rounded-xl relative overflow-hidden">
                <svg className="absolute inset-0 w-full h-full" viewBox="0 0 100 28">
                  <path className="animate-glow-line" d="M0 10 Q 20 12, 40 5 T 80 15 T 100 10" fill="none" stroke="#dcb8ff" strokeWidth="2" />
                  <circle className="animate-pulse" cx="100" cy="10" fill="#dcb8ff" r="1.5" />
                </svg>
              </div>
            </motion.div>

            <motion.div className="clay-card p-10 rounded-3xl space-y-8 border border-tertiary/20 group hover:scale-[1.02] transition-transform" variants={fadeIn}>
              <div className="flex justify-between items-center">
                <span className="text-tertiary font-label text-xs uppercase tracking-[0.2em]">System Alert</span>
                <span className="material-symbols-outlined text-error animate-pulse">warning</span>
              </div>
              <div className="text-5xl font-headline font-black text-error glow-tail">Low</div>
              <div className="text-sm text-on-surface/60 font-medium">Emotional Risk Index: Decreasing 12% week-on-week</div>
            </motion.div>
          </div>
        </motion.section>

        <motion.section
          className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#050505] px-8 py-24"
          initial="hidden"
          variants={staggerContainer}
          viewport={{ once: true }}
          whileInView="visible"
        >
          <div className="absolute inset-0 holographic-grid opacity-10" />
          <motion.h2 className="z-10 mb-16 text-center font-headline text-4xl font-black leading-none tracking-tighter md:text-6xl" variants={fadeIn}>
            Decode The
            <br />
            <span className="text-primary">Unspoken.</span>
          </motion.h2>

          <div className="relative flex h-[520px] w-full max-w-5xl items-center justify-center perspective-[2000px]">
            <div className="absolute z-20 flex h-28 w-28 items-center justify-center rounded-full border-4 border-white/20 bg-gradient-to-br from-primary to-primary-container shadow-[0_0_80px_rgba(173,198,255,0.6)] intelligence-pulse">
              <span className="material-symbols-outlined text-4xl text-white">hub</span>
            </div>

            <div className="absolute h-[220px] w-[220px] rounded-full border-[1.5px] border-primary/20 md:h-[320px] md:w-[320px]" style={{ transform: "rotateX(65deg)" }} />
            <div className="absolute h-[340px] w-[340px] rounded-full border-[1.5px] border-tertiary/20 md:h-[520px] md:w-[520px]" style={{ transform: "rotateX(65deg)" }} />
            <div className="absolute h-[460px] w-[460px] rounded-full border-[1.5px] border-white/5 md:h-[720px] md:w-[720px]" style={{ transform: "rotateX(65deg)" }} />

            <motion.div animate={{ y: [0, -20, 0] }} className="absolute top-[5%] md:top-[10%] left-[5%] md:left-[20%] z-30" transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}>
              <div className="p-4 md:p-6 clay-card rounded-2xl border-t-2 border-primary/60 shadow-2xl backdrop-blur-xl flex flex-col items-center gap-2 md:gap-3 hover:scale-110 transition-transform cursor-pointer">
                <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center flex-shrink-0">
                  <span className="material-symbols-outlined text-primary text-xl">router</span>
                </div>
                <span className="text-xs md:text-sm font-bold text-white whitespace-nowrap">Infrastructure Friction</span>
              </div>
            </motion.div>

            <motion.div animate={{ y: [0, 20, 0] }} className="absolute bottom-[10%] md:bottom-[20%] right-[5%] md:right-[15%] z-30" transition={{ duration: 5, repeat: Infinity, ease: "easeInOut", delay: 1 }}>
              <div className="p-4 md:p-6 clay-card rounded-2xl border-t-2 border-tertiary/60 shadow-2xl backdrop-blur-xl flex flex-col items-center gap-2 md:gap-3 hover:scale-110 transition-transform cursor-pointer">
                <div className="w-10 h-10 rounded-full bg-tertiary/20 flex items-center justify-center flex-shrink-0">
                  <span className="material-symbols-outlined text-tertiary text-xl">school</span>
                </div>
                <span className="text-xs md:text-sm font-bold text-white whitespace-nowrap">Curriculum Drift</span>
              </div>
            </motion.div>

            <motion.div animate={{ y: [0, -15, 0] }} className="absolute bottom-[20%] md:bottom-[30%] left-[2%] md:left-[10%] z-30" transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut", delay: 0.5 }}>
              <div className="p-4 md:p-6 clay-card rounded-2xl border-t-2 border-error/60 shadow-2xl backdrop-blur-xl flex flex-col items-center gap-2 md:gap-3 hover:scale-110 transition-transform cursor-pointer">
                <div className="w-10 h-10 rounded-full bg-error/20 flex items-center justify-center flex-shrink-0">
                  <span className="material-symbols-outlined text-error text-xl">group_off</span>
                </div>
                <span className="text-xs md:text-sm font-bold text-white whitespace-nowrap">Faculty Engagement</span>
              </div>
            </motion.div>

            <motion.div animate={{ y: [0, 25, 0] }} className="absolute top-[10%] md:top-[15%] right-[2%] md:right-[25%] z-30" transition={{ duration: 6, repeat: Infinity, ease: "easeInOut", delay: 2 }}>
              <div className="p-4 md:p-6 clay-card rounded-2xl border-t-2 border-white/60 shadow-2xl backdrop-blur-xl flex flex-col items-center gap-2 md:gap-3 hover:scale-110 transition-transform cursor-pointer">
                <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center flex-shrink-0">
                  <span className="material-symbols-outlined text-white text-xl">trending_down</span>
                </div>
                <span className="text-xs md:text-sm font-bold text-white whitespace-nowrap">Strategic Anxiety</span>
              </div>
            </motion.div>

            <svg className="absolute inset-0 w-full h-full z-10 pointer-events-none" preserveAspectRatio="none">
              <motion.line animate={{ pathLength: 1 }} className="opacity-60" initial={{ pathLength: 0 }} stroke="#adc6ff" strokeDasharray="6 6" strokeWidth="2" transition={{ duration: 2.5, repeat: Infinity, repeatType: "reverse", ease: "easeInOut" }} x1="50%" x2="25%" y1="50%" y2="20%"></motion.line>
              <motion.line animate={{ pathLength: 1 }} className="opacity-60" initial={{ pathLength: 0 }} stroke="#dcb8ff" strokeDasharray="6 6" strokeWidth="2" transition={{ duration: 3.5, repeat: Infinity, repeatType: "reverse", ease: "easeInOut", delay: 1 }} x1="50%" x2="80%" y1="50%" y2="80%"></motion.line>
              <motion.line animate={{ pathLength: 1 }} className="opacity-60" initial={{ pathLength: 0 }} stroke="#ffb4ab" strokeDasharray="6 6" strokeWidth="2" transition={{ duration: 3, repeat: Infinity, repeatType: "reverse", ease: "easeInOut", delay: 0.5 }} x1="50%" x2="15%" y1="50%" y2="70%"></motion.line>
              <motion.line animate={{ pathLength: 1 }} className="opacity-60" initial={{ pathLength: 0 }} stroke="#ffffff" strokeDasharray="6 6" strokeWidth="2" transition={{ duration: 4, repeat: Infinity, repeatType: "reverse", ease: "easeInOut", delay: 2 }} x1="50%" x2="70%" y1="50%" y2="25%"></motion.line>
            </svg>
          </div>
        </motion.section>

        <motion.section
          className="bg-surface-container-lowest px-8 py-24 md:px-24"
          initial="hidden"
          variants={staggerContainer}
          viewport={{ once: true, margin: "-100px" }}
          whileInView="visible"
        >
          <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center gap-20">
            <motion.div className="w-full md:w-1/2 space-y-10" variants={fadeIn}>
              <h2 className="font-headline text-4xl font-black leading-[0.9] tracking-tighter md:text-6xl">
                Predict Failure
                <br />
                <span className="text-primary">Before It Exists.</span>
              </h2>
              <div className="clay-card p-10 rounded-3xl border-t-4 border-error/50 space-y-6 bg-error/5">
                <div className="flex items-center gap-4 text-error">
                  <span className="material-symbols-outlined animate-bounce">analytics</span>
                  <span className="font-bold tracking-[0.2em] uppercase text-xs">High Probability Risk Warning</span>
                </div>
                <div className="text-4xl font-headline font-black text-white">72% Dissatisfaction Spike</div>
                <p className="text-on-surface/60 text-base">Sem-3 Engineering: Impending burnout detected due to curriculum overlap. Immediate intervention recommended.</p>
              </div>
            </motion.div>
            <motion.div className="w-full md:w-1/2 relative h-[500px] clay-card rounded-3xl overflow-hidden border border-white/5 bg-black/40" variants={fadeIn}>
              <div className="absolute inset-0 holographic-grid opacity-10" />
              <svg className="absolute bottom-0 w-full h-full" preserveAspectRatio="none" viewBox="0 0 100 100">
                <path d="M0 80 Q 20 75, 40 60 T 70 30 T 100 10 L 100 100 L 0 100 Z" fill="url(#grad1)" />
                <defs>
                  <linearGradient id="grad1" x1="0%" x2="0%" y1="0%" y2="100%">
                    <stop offset="0%" stopColor="#adc6ff" stopOpacity="0.3" />
                    <stop offset="100%" stopColor="#adc6ff" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path className="glow-tail" d="M0 80 Q 20 75, 40 60 T 70 30 T 100 10" fill="none" stroke="#adc6ff" strokeWidth="3" />
                <circle className="animate-ping" cx="100" cy="10" fill="#adc6ff" r="3" />
              </svg>
              <div className="absolute top-8 right-8 flex items-center gap-3 px-5 py-2 bg-black/60 rounded-full border border-white/10 backdrop-blur-md">
                <span className="w-2 h-2 bg-error rounded-full animate-pulse" />
                <span className="text-[10px] font-mono font-bold uppercase tracking-widest">Anomaly Detected</span>
              </div>
            </motion.div>
          </div>
        </motion.section>

        <motion.section
          className="relative flex flex-col items-center overflow-hidden bg-surface-container-low px-8 py-24"
          initial="hidden"
          variants={staggerContainer}
          viewport={{ once: true, margin: "-100px" }}
          whileInView="visible"
        >
          <div className="absolute inset-0 bg-primary/5 blur-[120px] -z-10" />
          <div className="max-w-5xl w-full space-y-12">
            <motion.div className="text-center space-y-6" variants={fadeIn}>
              <h2 className="font-headline text-4xl font-black leading-none tracking-tight md:text-6xl">Command Your Institution.</h2>
              <p className="text-lg font-light text-on-surface/60">Natural language synthesis of 1,000,000+ student sentiment vectors.</p>
            </motion.div>
            <motion.div className="clay-card rounded-[2rem] overflow-hidden border border-white/10 flex flex-col h-[500px] shadow-2xl relative" variants={fadeIn}>
              <div className="bg-white/5 p-6 flex justify-between items-center border-b border-white/5">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-full bg-primary flex items-center justify-center intelligence-pulse">
                    <span className="material-symbols-outlined text-on-primary-container text-xl" style={{ fontVariationSettings: "'FILL' 1" }}>
                      bolt
                    </span>
                  </div>
                  <div>
                    <p className="font-bold text-base text-white">EduIntelligence Core</p>
                    <p className="text-[9px] uppercase text-primary tracking-[0.2em] font-bold animate-pulse">Deep Reasoning Active</p>
                  </div>
                </div>
                <div className="flex gap-4">
                  <span className="text-[9px] font-mono text-on-surface/20">MEM: 8.4GB</span>
                  <span className="material-symbols-outlined text-on-surface/40 cursor-pointer hover:text-white transition-colors">settings_input_component</span>
                </div>
              </div>
              <div className="flex-grow p-8 space-y-8 overflow-y-auto" style={{ scrollbarWidth: "none" }}>
                <div className="flex justify-end">
                  <div className="bg-primary/20 p-5 rounded-2xl rounded-tr-none max-w-sm text-sm text-white border border-primary/10">
                    &quot;Synthesize student sentiment regarding the new medical lab facility.&quot;
                  </div>
                </div>
                <div className="flex justify-start gap-4">
                  <div className="w-8 h-8 rounded-full bg-tertiary/30 flex items-center justify-center flex-shrink-0 border border-tertiary/20">
                    <span className="material-symbols-outlined text-tertiary text-sm">auto_awesome</span>
                  </div>
                  <div className="bg-white/5 p-5 rounded-2xl rounded-tl-none max-w-lg text-sm space-y-4 border border-white/5">
                    <p className="leading-relaxed">Analyzing Medical Sciences cohort (n=1,240). Sentiment is overall positive (92%), however, a cluster of 84 students reported &quot;Access Protocol Friction&quot; during evening hours.</p>
                    <div className="flex gap-3">
                      <Link className="rounded-full border border-primary/20 bg-primary/10 px-4 py-1.5 text-[10px] font-bold text-primary transition-all hover:bg-primary/20" href="/login">
                        Generate Solution Protocol
                      </Link>
                      <Link className="rounded-full border border-white/10 bg-white/5 px-4 py-1.5 text-[10px] font-bold text-on-surface/60 transition-all hover:text-white" href="/login">
                        Export To PDF
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
              <div className="p-6 bg-black/40 border-t border-white/10 flex items-center gap-4">
                <input className="flex-grow bg-white/5 border border-white/10 rounded-full px-6 py-4 focus:ring-2 focus:ring-primary/20 focus:border-primary text-sm placeholder:text-white/20 transition-all outline-none" placeholder="Query the institutional consciousness..." type="text" />
                <Link className="flex h-12 w-12 items-center justify-center rounded-full bg-primary text-on-primary shadow-[0_10px_30px_rgba(173,198,255,0.4)] transition-transform hover:scale-110" href="/login">
                  <span className="material-symbols-outlined text-xl">send</span>
                </Link>
              </div>
            </motion.div>
          </div>
        </motion.section>

        <motion.section
          className="relative bg-surface-container-lowest px-8 py-28 text-center"
          initial="hidden"
          variants={staggerContainer}
          viewport={{ once: true, margin: "-100px" }}
          whileInView="visible"
        >
          <div className="absolute inset-0 holographic-grid opacity-5" />
          <div className="max-w-6xl mx-auto space-y-20 relative z-10">
            <motion.h2 className="bg-gradient-to-b from-white to-white/10 bg-clip-text font-headline text-4xl font-black leading-none tracking-tighter text-transparent md:text-[6rem]" variants={fadeIn}>
              Absolute Control.
            </motion.h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-12 text-left">
              <motion.div className="clay-card p-10 rounded-[2rem] space-y-6 transform md:rotate-2 hover:rotate-0 transition-transform duration-700" variants={fadeIn}>
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center">
                    <span className="material-symbols-outlined text-primary text-2xl">terminal</span>
                  </div>
                  <h3 className="font-headline font-extrabold text-2xl">Q4 Strategy Deck</h3>
                </div>
                <div className="relative rounded-xl overflow-hidden group">
                  <img alt="data visualization chart" className="w-full h-48 object-cover opacity-60 group-hover:scale-110 transition-transform duration-[2s]" src="https://lh3.googleusercontent.com/aida-public/AB6AXuAMjxF6bnTqtnDxYpZ8nRqDV8Ped4Mndc6Ce74hI9CMouCyZZk6L73GoxtK8LNs72pe2N-zqxABVyYUTbbhCzQcCo2SVxZP6zPiiVMVeEbe3q5K_Lx8geN4aKdWRHak-zi7Xj0LFCrleEGmjIF-IxxM9YDLjycMCSZdxv8mZevg9GmQrlr0SivVs0XYUAs9LeiX35Zeyb9wtpZrct0mHBKDyw919p0k52LQ6PB2qevWirZE4Up8U9GQaY0aAj4Z2CN-75qhW06SLEJN" />
                  <div className="absolute inset-0 bg-primary/20 mix-blend-overlay" />
                </div>
                <p className="text-on-surface/40 text-base leading-relaxed">Automated executive intelligence generated through 4D sentiment analysis across all institutional touchpoints.</p>
              </motion.div>

              <motion.div className="clay-card p-10 rounded-[2rem] space-y-6 transform md:-rotate-1 md:translate-y-12 hover:rotate-0 transition-transform duration-700" variants={fadeIn}>
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-full bg-tertiary/20 flex items-center justify-center">
                    <span className="material-symbols-outlined text-tertiary text-2xl">psychology_alt</span>
                  </div>
                  <h3 className="font-headline font-extrabold text-2xl">Emotional Topology</h3>
                </div>
                <div className="relative rounded-xl overflow-hidden group">
                  <img alt="neural network visualization" className="w-full h-48 object-cover opacity-60 group-hover:scale-110 transition-transform duration-[2s]" src="https://lh3.googleusercontent.com/aida-public/AB6AXuADMp23UpBS9LKp3TyvRkslfO4kem8jvX6CB_RaYVJX_8-1IvlvrBBxhV4ejy19-rJfLATe3zMmHVGt9bQfgEMCy2k8BRCJN8TVT9cgeN_g0P7Aymy0-w7fihJkU47w2ChEQ3ReVFfPHI_dHfToqzBjJlpMzR8qz3QfQi3_mrmmPSxCCjZGtUwV0TaYc8RifWrXyCeYUA-BoCQ7tQZY8HMKwCzKot0sL1ssFukmnLUQYK7rCIIbkLTvMxUX1k280phR8aZHKnG1jZIK" />
                  <div className="absolute inset-0 bg-tertiary/20 mix-blend-overlay" />
                </div>
                <p className="text-on-surface/40 text-base leading-relaxed">Map the hidden emotional landscape of your campus with pinpoint accuracy. Know precisely what needs to change.</p>
              </motion.div>
            </div>
          </div>
        </motion.section>
      </main>
      <Footer />
    </>
  );
}
