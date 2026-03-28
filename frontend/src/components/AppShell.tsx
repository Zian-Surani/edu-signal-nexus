"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import Sidebar from "@/components/Sidebar";
import { pageMeta } from "@/components/navConfig";
import { useAuth } from "@/contexts/AuthContext";

interface AppShellProps {
  active: string;
  children: ReactNode;
}

export default function AppShell({ active, children }: AppShellProps) {
  const { user } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const meta = pageMeta[active] ?? {
    label: "Control Room",
    phase: "Live Session",
    eyebrow: "Institutional Workspace",
  };
  const [shellSearch, setShellSearch] = useState("");
  const initials = (user?.name || "Edu Feedback")
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const identityLabel = user?.name || "Chief Auditor";
  const identityMeta = user?.institution || meta.label;

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    const currentSearch = new URLSearchParams(window.location.search).get("search") || "";
    setShellSearch(currentSearch);
  }, [pathname]);

  function submitGlobalSearch() {
    const query = shellSearch.trim();
    if (!query) {
      router.push("/feedback");
      return;
    }
    const params = new URLSearchParams({ search: query });
    if (pathname === "/feedback") {
      router.replace(`/feedback?${params.toString()}`);
      return;
    }
    router.push(`/feedback?${params.toString()}`);
  }

  return (
    <>
      <div className="fixed inset-0 bg-[#0e0e0e] -z-20 pointer-events-none"></div>

      <Sidebar active={active} />

      <header className="fixed top-0 right-0 left-20 z-40 flex justify-between items-center px-12 h-20 bg-[#0e0e0e]/60 backdrop-blur-2xl border-b border-white/10 shadow-[0_4px_30px_rgba(0,0,0,0.5)]">
        <div className="flex items-center gap-8">
          <div className="flex items-center gap-4 bg-surface-container-lowest rounded-full px-4 py-2 border border-white/5">
            <span className="material-symbols-outlined text-[#adc6ff] text-lg">search</span>
            <input
              className="bg-transparent border-none outline-none focus:ring-0 text-xs font-headline uppercase tracking-widest w-56 text-on-surface placeholder:text-neutral-600"
              onChange={(event) => setShellSearch(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  submitGlobalSearch();
                }
              }}
              placeholder="Search feedback, faculty..."
              type="text"
              value={shellSearch}
            />
            <button
              className="rounded-full bg-primary/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-primary transition-colors hover:bg-primary/20"
              onClick={submitGlobalSearch}
              type="button"
            >
              Go
            </button>
          </div>
        </div>
        <div className="flex items-center gap-6">
          <Link
            aria-label="Open settings"
            className="group flex h-14 w-14 items-center justify-end overflow-hidden rounded-full bg-[linear-gradient(90deg,#cfaff3,#c6a1f3)] p-[4px] shadow-[0_18px_35px_rgba(71,16,118,0.35)] transition-[width,transform,box-shadow] duration-500 ease-[0.16,1,0.3,1] hover:w-[16rem] hover:-translate-y-0.5 hover:shadow-[0_24px_45px_rgba(71,16,118,0.45)] focus-visible:w-[16rem] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#dcb8ff]/60"
            href="/settings"
            title={identityLabel}
          >
            <div className="flex w-0 flex-1 items-center justify-start overflow-hidden transition-[width] duration-500 ease-[0.16,1,0.3,1] group-hover:w-[11rem] group-focus-visible:w-[11rem]">
              <div className="min-w-0 pl-5 pr-3 opacity-0 transition-all duration-300 ease-out group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100 translate-x-3">
                <p className="truncate text-[11px] font-headline font-black uppercase tracking-[0.24em] text-[#46106f]">
                  {identityLabel}
                </p>
                <p className="truncate text-[10px] font-bold uppercase tracking-[0.22em] text-[#6f469d]">
                  {identityMeta}
                </p>
              </div>
            </div>
            <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[radial-gradient(circle_at_30%_30%,#6c1bb1,#54118d_55%,#3b0867)] text-white shadow-[0_0_0_5px_rgba(255,255,255,0.22),0_12px_25px_rgba(52,8,92,0.45)]">
              <span
                className="material-symbols-outlined text-[20px]"
                style={{ fontVariationSettings: "'FILL' 1" }}
              >
                auto_awesome
              </span>
              <span className="absolute -left-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-white/90 text-[9px] font-black text-[#4b0e7a] shadow-[0_6px_14px_rgba(255,255,255,0.35)]">
                {initials}
              </span>
            </span>
          </Link>
        </div>
      </header>

      {/* Main Canvas uses padding matching the raw HTML */}
      <main className="ml-20 pt-20 relative z-10 min-h-screen grid-texture">
        {children}
      </main>
    </>
  );
}
