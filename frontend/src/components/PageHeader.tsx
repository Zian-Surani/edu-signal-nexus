import type { ReactNode } from "react";

interface PageHeaderProps {
  eyebrow: string;
  title: string;
  description: string;
  actions?: ReactNode;
}

export default function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: PageHeaderProps) {
  return (
    <header className="panel-shell relative overflow-hidden rounded-[2.3rem] px-7 py-8 md:px-10 md:py-10">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(173,198,255,0.12),transparent_30%),radial-gradient(circle_at_bottom_left,rgba(220,184,255,0.08),transparent_28%)]" />
      <div className="relative flex flex-col gap-8 xl:flex-row xl:items-end xl:justify-between">
        <div className="max-w-4xl">
          <div className="pill-label">{eyebrow}</div>
          <h1 className="mt-6 font-headline text-4xl font-black tracking-[-0.04em] text-white md:text-6xl">
          {title}
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-on-surface-variant md:text-lg">
            {description}
          </p>
        </div>
        {actions ? <div className="grid gap-3 sm:grid-cols-2">{actions}</div> : null}
      </div>
    </header>
  );
}
