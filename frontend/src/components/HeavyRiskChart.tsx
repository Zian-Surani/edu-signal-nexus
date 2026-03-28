"use client";

import React from "react";

interface RiskPoint {
  week: string;
  satisfaction: number | null;
  riskScore: number | null;
  predicted: number | null;
}

interface DepartmentRiskBar {
  dept: string;
  risk: number;
  satisfaction: number;
}

function buildPath(values: number[], height = 200) {
  const points = values.length ? values : [62, 60, 59, 58, 57, 55, 54, 53];
  const numPoints = Math.max(points.length - 1, 1);
  return points
    .map((point, index) => {
      const x = index * (1000 / numPoints);
      const y = height - point * 1.6;
      if (index === 0) return `M0,${y}`;
      if (index === 1) return `Q${x / 2},${y} ${x},${y}`;
      return `T${x},${y}`;
    })
    .join(" ");
}

export default function HeavyRiskChart({ forecast, departments = [] }: { forecast: RiskPoint[]; departments?: DepartmentRiskBar[] }) {
  const predictedPath = buildPath(forecast.map((point) => point.predicted || 0));
  const actualValues = forecast.filter((point) => point.satisfaction !== null).map((point) => point.satisfaction || 0);
  const actualPath = buildPath(actualValues.length ? actualValues : forecast.map((point) => point.predicted || 0));
  const departmentBars = departments.length
    ? departments.slice(0, 7)
    : [
        { dept: "STEM", risk: 24, satisfaction: 78 },
        { dept: "HUM", risk: 29, satisfaction: 72 },
        { dept: "MED", risk: 18, satisfaction: 84 },
        { dept: "ART", risk: 31, satisfaction: 69 },
        { dept: "LAW", risk: 27, satisfaction: 74 },
        { dept: "BUS", risk: 34, satisfaction: 68 },
        { dept: "ENG", risk: 22, satisfaction: 76 },
      ];

  return (
    <>
      <div className="absolute bottom-32 left-10 right-10 h-64 z-0">
        <svg className="w-full h-full overflow-visible" preserveAspectRatio="none" viewBox="0 0 1000 200">
          <defs>
            <linearGradient id="glowGradient" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#4b8eff" stopOpacity="0.3"></stop>
              <stop offset="100%" stopColor="#b56eff" stopOpacity="0"></stop>
            </linearGradient>
            <filter id="neonGlow">
              <feGaussianBlur result="blur" stdDeviation="6"></feGaussianBlur>
              <feComposite in="SourceGraphic" in2="blur" operator="over"></feComposite>
            </filter>
          </defs>
          {/* Fog Light Under Curve */}
          <path d={`${predictedPath} L1000,200 L0,200 Z`} fill="url(#glowGradient)"></path>
          <path d={actualPath} fill="none" stroke="rgba(220,184,255,0.55)" strokeDasharray="8 6" strokeLinecap="round" strokeWidth="2"></path>
          {/* Glowing Neon Line */}
          <path d={predictedPath} fill="none" filter="url(#neonGlow)" stroke="#adc6ff" strokeLinecap="round" strokeWidth="4"></path>
          {/* Points highlighting */}
          {forecast.map((point, index) => {
             const numPoints = Math.max(forecast.length - 1, 1);
             const x = index * (1000 / numPoints);
             const predictedY = 200 - ((point.predicted || 0) * 1.6);
             const actualY = point.satisfaction !== null ? 200 - ((point.satisfaction || 0) * 1.6) : null;
             return (
               <React.Fragment key={point.week}>
                 <circle cx={x} cy={predictedY} fill={index === forecast.length - 1 ? "#dcb8ff" : "#adc6ff"} r={index === Math.floor(forecast.length / 2) ? 6 : 4} className={index === Math.floor(forecast.length / 2) ? "animate-pulse" : undefined}></circle>
                 {actualY !== null ? <circle cx={x} cy={actualY} fill="#dcb8ff" r="3"></circle> : null}
               </React.Fragment>
             );
          })}
        </svg>
      </div>

      {/* Department Risk Stacking Chart Integration */}
      <div className="absolute bottom-10 left-10 right-10 flex items-end gap-3 h-20 px-4">
        {departmentBars.map((dept) => (
           <div key={dept.dept} className="flex-1 flex flex-col gap-1 items-center group/bar">
            <div className="w-full rounded-t-lg bg-primary/25 transition-all group-hover/bar:bg-primary/40" style={{ height: `${Math.max(18, dept.satisfaction * 0.55)}px` }}></div>
            <div className="w-full rounded-b-lg bg-tertiary/25" style={{ height: `${Math.max(10, dept.risk * 1.1)}px` }}></div>
            <span className="text-[8px] text-neutral-500 mt-2 uppercase font-bold tracking-widest">{dept.dept}</span>
          </div>
        ))}
      </div>
    </>
  );
}
