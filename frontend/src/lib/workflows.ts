import type { AxiosInstance } from "axios";

export function buildCopilotPath(question: string, autorun = false) {
  const params = new URLSearchParams({ q: question });
  if (autorun) {
    params.set("autorun", "1");
  }
  return `/copilot?${params.toString()}`;
}

export function downloadTextFile(filename: string, content: string, mimeType = "text/plain;charset=utf-8") {
  const blob = new Blob([content], { type: mimeType });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

function escapeCsvCell(value: unknown) {
  const raw = String(value ?? "");
  return `"${raw.replaceAll("\"", "\"\"")}"`;
}

export function downloadRowsAsCsv(filename: string, rows: Array<Record<string, unknown>>) {
  if (!rows.length) {
    return;
  }
  const headers = Object.keys(rows[0]);
  const lines = [
    headers.join(","),
    ...rows.map((row) => headers.map((header) => escapeCsvCell(row[header])).join(",")),
  ];
  downloadTextFile(filename, lines.join("\n"), "text/csv;charset=utf-8");
}

export async function generateAndDownloadPdfReport(
  api: AxiosInstance,
  modules: string[],
) {
  const reportResponse = await api.post<{ report_id: string }>("/report/generate", {
    modules,
    format: "pdf",
  });
  const downloadResponse = await api.get(`/report/download/${reportResponse.data.report_id}`, {
    responseType: "blob",
  });
  const blob = new Blob([downloadResponse.data], { type: "application/pdf" });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${reportResponse.data.report_id}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
  return reportResponse.data.report_id;
}
