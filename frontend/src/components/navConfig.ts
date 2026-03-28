export const navItems = [
  { icon: "space_dashboard", path: "/dashboard", id: "dashboard", label: "Intelligence Hub" },
  { icon: "forum", path: "/feedback", id: "feedback", label: "Feedback Explorer" },
  { icon: "groups", path: "/faculty", id: "faculty", label: "Faculty Atlas" },
  { icon: "monitoring", path: "/risk", id: "risk", label: "Risk Matrix" },
  { icon: "multiline_chart", path: "/sentiment", id: "sentiment", label: "Sentiment Flow" },
  { icon: "model_training", path: "/audit", id: "audit", label: "Audit Engine" },
  { icon: "smart_toy", path: "/copilot", id: "copilot", label: "Evidence Copilot" },
  { icon: "inventory_2", path: "/archive", id: "archive", label: "Institution Archive" },
  { icon: "settings", path: "/settings", id: "settings", label: "System Settings" },
] as const;

export const pageMeta: Record<
  string,
  {
    label: string;
    phase: string;
    eyebrow: string;
  }
> = {
  dashboard: {
    label: "Intelligence Hub",
    phase: "Semester Alpha",
    eyebrow: "Institutional Command Layer",
  },
  feedback: {
    label: "Feedback Explorer",
    phase: "Signal Intake",
    eyebrow: "Narrative Intelligence Feed",
  },
  faculty: {
    label: "Faculty Atlas",
    phase: "Teaching Signal Graph",
    eyebrow: "Faculty Reputation Command",
  },
  risk: {
    label: "Risk Matrix",
    phase: "Predictive Console",
    eyebrow: "Forecasting Engine",
  },
  sentiment: {
    label: "Sentiment Flow",
    phase: "Live Stream",
    eyebrow: "Emotion and Topic Telemetry",
  },
  audit: {
    label: "Audit Engine",
    phase: "Pipeline Control",
    eyebrow: "Model and Dataset Operations",
  },
  copilot: {
    label: "Evidence Copilot",
    phase: "Grounded Assist",
    eyebrow: "Institutional Decision Support",
  },
  archive: {
    label: "Institution Archive",
    phase: "Report Vault",
    eyebrow: "Historical Datasets and Exports",
  },
  settings: {
    label: "System Settings",
    phase: "Tenant Config",
    eyebrow: "Access and Runtime Controls",
  },
};
