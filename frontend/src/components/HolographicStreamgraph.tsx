"use client";

import React from "react";

interface TrendPoint {
  month: string;
  positive: number;
  negative: number;
  neutral: number;
}

export default function HolographicStreamgraph({ trend }: { trend: TrendPoint[] }) {
  const numPoints = Math.max(trend.length - 1, 1);

  const buildSmoothPath = (getData: (pt: TrendPoint) => number) => {
    return trend
      .map((point, index) => {
        const x = index * (1000 / numPoints);
        const y = 100 - getData(point);
        if (index === 0) return `M0 ${y}`;
        if (index === 1) return `Q${x / 2} ${y} ${x} ${y}`;
        return `T${x} ${y}`;
      })
      .join(" ");
  };

  const pathPositive = trend.length > 0 ? buildSmoothPath((p) => p.positive) : "M0,50 Q100,20 200,80 T400,30 T600,70 T800,40 T1000,60";
  const pathNegative = trend.length > 0 ? buildSmoothPath((p) => p.negative) : "M0,30 Q150,90 300,20 T600,80 T900,40 T1000,50";
  const pathNeutral = trend.length > 0 ? buildSmoothPath((p) => p.neutral) : "M0,50 C200,50 300,10 500,50 S800,90 1000,50";

  return (
    <div className="absolute inset-0 flex flex-col justify-around py-12 px-8">
      {/* Stream 1: Positive (Primary) */}
      <div className="relative h-24 w-full">
        <svg className="w-full h-full overflow-visible opacity-80" preserveAspectRatio="none" viewBox="0 0 1000 100">
          <path className="opacity-30" d={pathPositive} fill="none" stroke="url(#grad1)" strokeLinecap="round" strokeWidth="40"></path>
          <path d={pathPositive} fill="none" stroke="#adc6ff" strokeWidth="2"></path>
          <circle className="intelligence-pulse" cx="200" cy="80" fill="#adc6ff" r="4">
            <animate attributeName="r" dur="2s" repeatCount="indefinite" values="4;8;4"></animate>
          </circle>
          <defs>
            <linearGradient id="grad1" x1="0%" x2="100%" y1="0%" y2="0%">
              <stop offset="0%" style={{ stopColor: "#4b8eff", stopOpacity: 0 }}></stop>
              <stop offset="20%" style={{ stopColor: "#4b8eff", stopOpacity: 0.6 }}></stop>
              <stop offset="50%" style={{ stopColor: "#adc6ff", stopOpacity: 0.8 }}></stop>
              <stop offset="80%" style={{ stopColor: "#4b8eff", stopOpacity: 0.6 }}></stop>
              <stop offset="100%" style={{ stopColor: "#4b8eff", stopOpacity: 0 }}></stop>
            </linearGradient>
          </defs>
        </svg>
        <div className="absolute left-4 -top-2 text-[10px] font-headline font-bold uppercase tracking-widest text-primary/60">Harmony / Positive Flow</div>
      </div>

      {/* Stream 2: Negative (Tertiary) */}
      <div className="relative h-32 w-full">
        <svg className="w-full h-full overflow-visible" preserveAspectRatio="none" viewBox="0 0 1000 100">
          <path className="opacity-20" d={pathNegative} fill="none" stroke="url(#grad2)" strokeLinecap="round" strokeWidth="60"></path>
          <path d={pathNegative} fill="none" stroke="#dcb8ff" strokeWidth="3"></path>
          <circle className="intelligence-pulse" cx="600" cy="80" fill="#dcb8ff" r="5">
            <animate attributeName="opacity" dur="1.5s" repeatCount="indefinite" values="1;0.2;1"></animate>
          </circle>
          <defs>
            <linearGradient id="grad2" x1="0%" x2="100%" y1="0%" y2="0%">
              <stop offset="0%" style={{ stopColor: "#b56eff", stopOpacity: 0 }}></stop>
              <stop offset="30%" style={{ stopColor: "#b56eff", stopOpacity: 0.5 }}></stop>
              <stop offset="70%" style={{ stopColor: "#dcb8ff", stopOpacity: 0.7 }}></stop>
              <stop offset="100%" style={{ stopColor: "#b56eff", stopOpacity: 0 }}></stop>
            </linearGradient>
          </defs>
        </svg>
        <div className="absolute left-12 -top-4 text-[10px] font-headline font-bold uppercase tracking-widest text-tertiary/60">Friction / Negative Flow</div>
      </div>

      {/* Stream 3: Neutral (Secondary) */}
      <div className="relative h-20 w-full">
        <svg className="w-full h-full overflow-visible opacity-60" preserveAspectRatio="none" viewBox="0 0 1000 100">
          <path className="opacity-25" d={pathNeutral} fill="none" stroke="url(#grad3)" strokeLinecap="round" strokeWidth="25"></path>
          <path d={pathNeutral} fill="none" stroke="#4b8eff" strokeDasharray="10 5" strokeWidth="1.5"></path>
          <defs>
            <linearGradient id="grad3" x1="0%" x2="100%" y1="0%" y2="0%">
              <stop offset="0%" style={{ stopColor: "#005bc1", stopOpacity: 0 }}></stop>
              <stop offset="50%" style={{ stopColor: "#4b8eff", stopOpacity: 0.4 }}></stop>
              <stop offset="100%" style={{ stopColor: "#005bc1", stopOpacity: 0 }}></stop>
            </linearGradient>
          </defs>
        </svg>
        <div className="absolute right-8 top-0 text-[10px] font-headline font-bold uppercase tracking-widest text-blue-200/40">Baseline / Neutral Drift</div>
      </div>

      {/* X-Axis labels for trend months */}
      <div className="absolute bottom-4 left-8 right-8 flex justify-between px-8">
        {trend.slice(0, 8).map((t, i) => (
          <span key={i} className="text-[10px] uppercase font-bold text-outline-variant">{t.month}</span>
        ))}
      </div>
    </div>
  );
}
