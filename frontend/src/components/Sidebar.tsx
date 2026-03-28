"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { navItems } from "@/components/navConfig";
import { useAuth } from "@/contexts/AuthContext";

export default function Sidebar({ active }: { active: string }) {
  const pathname = usePathname();
  const { logout, user } = useAuth();

  return (
    <nav className="fixed left-0 top-0 h-full z-50 flex flex-col py-8 bg-neutral-900/80 dark:bg-[#0e0e0e] w-20 hover:w-64 transition-all duration-500 ease-[0.16,1,0.3,1] rounded-r-[3rem] border-r border-white/5 shadow-[4px_0px_24px_rgba(173,198,255,0.05)] group">
      <div className="px-6 mb-12 flex items-center gap-4">
        <div className="text-2xl font-black tracking-tighter text-[#adc6ff]">EF</div>
        <div className="opacity-0 group-hover:opacity-100 transition-opacity duration-300 whitespace-nowrap">
          <p className="font-headline font-bold tracking-tight text-sm text-[#adc6ff]">EduFeedback</p>
          <p className="text-[10px] uppercase tracking-widest text-neutral-500">Sovereign Intelligence</p>
        </div>
      </div>

      <div className="flex-1 space-y-2 px-3">
        {navItems.map((item) => {
          const isActive = active === item.id || pathname === item.path;
          return (
            <Link
              key={item.id}
              href={item.path}
              className={`flex items-center gap-4 p-4 rounded-xl transition-all ${
                isActive
                  ? "duration-400 scale-95 active:scale-90 bg-gradient-to-r from-[#4b8eff]/20 to-transparent text-[#adc6ff] border-l-4 border-[#adc6ff] shadow-[0_0_15px_rgba(181,110,255,0.3)]"
                  : "duration-300 hover:bg-white/5 text-neutral-500 hover:text-neutral-200"
              }`}
            >
              <span className="material-symbols-outlined text-2xl">
                {item.icon}
              </span>
              <span className="font-headline font-bold tracking-tight text-sm opacity-0 group-hover:opacity-100 transition-opacity duration-300 whitespace-nowrap">
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>

      <div className="px-3 pt-4 border-t border-white/5">
        <button
          onClick={logout}
          className="w-full flex items-center gap-4 p-4 rounded-xl transition-all duration-300 hover:bg-white/5 text-neutral-500 hover:text-red-400"
        >
          <span className="material-symbols-outlined text-2xl">logout</span>
          <span className="font-headline font-bold tracking-tight text-sm opacity-0 group-hover:opacity-100 transition-opacity duration-300 whitespace-nowrap">
            Logout
          </span>
        </button>
      </div>
    </nav>
  );
}
