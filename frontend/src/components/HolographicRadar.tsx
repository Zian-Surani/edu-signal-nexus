"use client";

import React from "react";

interface Metrics {
  empathy: number;
  clarity: number;
  speed: number;
  rigor: number;
  innovation: number;
  support: number;
}

export default function HolographicRadar({ metrics }: { metrics: Metrics | undefined }) {
  // Using a fallback for undefined metrics
  const m = metrics || {
    empathy: 0,
    clarity: 0,
    speed: 0,
    rigor: 0,
    innovation: 0,
    support: 0,
  };

  // Convert 0-100 metric into a radius (0-50, where center is 50,50 in a 100x100 viewBox)
  const getCoords = (val: number, angleDegrees: number) => {
    // Math.PI / 180 = 0.0174533
    // Shift top to -90 deg
    const angleRad = (angleDegrees - 90) * 0.0174533;
    const r = (val / 100) * 45; // max radius 45 to fit inside 100x100
    return `${50 + r * Math.cos(angleRad)},${50 + r * Math.sin(angleRad)}`;
  };

  // 6 dimensions: Empathy, Clarity, Speed, Rigor, Innovation, Support
  // Degrees: 0, 60, 120, 180, 240, 300
  const currentPath = `
    ${getCoords(m.empathy, 0)} 
    ${getCoords(m.clarity, 60)} 
    ${getCoords(m.speed, 120)} 
    ${getCoords(m.rigor, 180)} 
    ${getCoords(m.innovation, 240)} 
    ${getCoords(m.support, 300)}
  `;

  // Fallback institutional mean (static as per design)
  const meanPath = `
    ${getCoords(75, 0)} 
    ${getCoords(65, 60)} 
    ${getCoords(70, 120)} 
    ${getCoords(60, 180)} 
    ${getCoords(55, 240)} 
    ${getCoords(80, 300)}
  `;

  return (
    <div className="relative w-80 h-80 z-10 mx-auto">
      {/* Background Circles */}
      <div className="absolute inset-0 border border-white/5 rounded-full"></div>
      <div className="absolute inset-[15%] border border-white/5 rounded-full"></div>
      <div className="absolute inset-[30%] border border-white/5 rounded-full"></div>
      <div className="absolute inset-[45%] border border-white/5 rounded-full"></div>

      {/* Axis Lines */}
      <div className="absolute top-1/2 left-0 w-full h-[1px] bg-white/5"></div>
      <div className="absolute left-1/2 top-0 w-[1px] h-full bg-white/5"></div>
      <div className="absolute inset-0 rotate-45 border-l border-white/5 h-full left-1/2"></div>
      <div className="absolute inset-0 -rotate-45 border-l border-white/5 h-full left-1/2"></div>

      {/* Radar Polygons */}
      <svg className="absolute inset-0 w-full h-full drop-shadow-[0_0_15px_rgba(181,110,255,0.4)]" viewBox="0 0 100 100">
        <polygon fill="rgba(173,198,255,0.1)" stroke="#adc6ff" strokeWidth="0.5" points={meanPath}></polygon>
        <polygon fill="rgba(220,184,255,0.15)" stroke="#dcb8ff" strokeWidth="1.5" points={currentPath}></polygon>
      </svg>

      {/* Labels */}
      <span className="absolute -top-6 left-1/2 -translate-x-1/2 text-[10px] uppercase font-bold text-neutral-400">Empathy</span>
      <span className="absolute top-[18%] -right-8 text-[10px] uppercase font-bold text-neutral-400">Clarity</span>
      <span className="absolute bottom-[18%] -right-8 text-[10px] uppercase font-bold text-neutral-400">Speed</span>
      <span className="absolute -bottom-6 left-1/2 -translate-x-1/2 text-[10px] uppercase font-bold text-neutral-400">Rigor</span>
      <span className="absolute bottom-[18%] -left-12 text-[10px] uppercase font-bold text-neutral-400 z-20">Innovation</span>
      <span className="absolute top-[18%] -left-8 text-[10px] uppercase font-bold text-neutral-400 z-20">Support</span>
    </div>
  );
}
