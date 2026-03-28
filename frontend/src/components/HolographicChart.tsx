"use client";

import React from "react";

interface TrendPoint {
  month: string;
  positive: number;
  negative: number;
  neutral: number;
}

export default function HolographicChart({ trend }: { trend: TrendPoint[] }) {
  const numPoints = Math.max(trend.length - 1, 1);

  // Helper to build a smooth path string for SVG
  const buildSmoothPath = (getData: (pt: TrendPoint) => number) => {
    return trend
      .map((point, index) => {
        const x = index * (1000 / numPoints);
        // data goes 0-100, chart is 0-100 high, so flip y
        // adding arbitrary height padding for visual
        const y = 80 - (getData(point) * 0.8);
        if (index === 0) return `M0 ${y}`;
        if (index === 1) return `Q${x / 2} ${y} ${x} ${y}`;
        return `T${x} ${y}`;
      })
      .join(" ");
  };

  const pathPositive = trend.length > 0 ? buildSmoothPath((p) => p.positive) : "M0 80 Q 250 10 500 50 T 1000 20";
  const pathNegative = trend.length > 0 ? buildSmoothPath((p) => p.negative) : "M0 90 Q 200 60 400 80 T 1000 40";
  const pathNeutral = trend.length > 0 ? buildSmoothPath((p) => p.neutral) : "M0 95 Q 250 80 500 90 T 1000 85";

  return (
    <div className="relative mt-8 overflow-hidden rounded-[1.8rem] border border-white/10 bg-[#0a121d] p-5">
      <div className="pointer-events-none absolute inset-0 grid-texture opacity-50" />
      <svg className="w-full h-64 overflow-visible relative z-10" preserveAspectRatio="none" viewBox="0 0 1000 100">
        <defs>
          <linearGradient id="gradient-blue" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#adc6ff" stopOpacity="0"></stop>
            <stop offset="50%" stopColor="#adc6ff" stopOpacity="1"></stop>
            <stop offset="100%" stopColor="#4b8eff" stopOpacity="0.5"></stop>
          </linearGradient>
          <linearGradient id="gradient-purple" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#dcb8ff" stopOpacity="0"></stop>
            <stop offset="50%" stopColor="#dcb8ff" stopOpacity="1"></stop>
            <stop offset="100%" stopColor="#b56eff" stopOpacity="0.5"></stop>
          </linearGradient>
        </defs>

        {/* Glow behind */}
        <path d={pathPositive} fill="none" stroke="rgba(173,198,255,0.15)" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" />
        <path d={pathNegative} fill="none" stroke="rgba(220,184,255,0.12)" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" />
        
        {/* Core neon lines as per raw stitch */}
        <path d={pathPositive} fill="none" stroke="url(#gradient-blue)" strokeLinecap="round" strokeWidth="4" />
        <path d={pathNegative} fill="none" stroke="url(#gradient-purple)" strokeDasharray="10 5" strokeLinecap="round" strokeWidth="3" />
        {/* Added neutral just to render it */}
        <path d={pathNeutral} fill="none" stroke="rgba(144,221,202,0.9)" strokeDasharray="3 5" strokeLinecap="round" strokeWidth="2" />
      </svg>
      <div className="mt-4 flex flex-wrap gap-3 text-[11px] font-bold uppercase tracking-[0.22em] relative z-10">
        <div className="rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-primary shadow-[0_0_10px_rgba(173,198,255,0.2)]">Positive</div>
        <div className="rounded-full border border-tertiary/20 bg-tertiary/10 px-3 py-1 text-tertiary">Negative</div>
        <div className="rounded-full border border-secondary/20 bg-secondary/10 px-3 py-1 text-secondary">Neutral</div>
      </div>
      <div className="mt-4 grid grid-cols-4 gap-2 text-xs uppercase tracking-[0.25em] text-outline md:grid-cols-8 relative z-10">
        {trend.map((point) => (
          <div key={point.month}>{point.month}</div>
        ))}
      </div>
    </div>
  );
}
