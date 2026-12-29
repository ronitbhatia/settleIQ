import { review, deadline, settings, check, type Review } from "./domain";
export const key = "settleiq:v1";
export const initial = {
  version: 1,
  cycle: 1,
  cutoff: settings.cutoffLocal,
  actions: [] as Review[],
};
export type State = typeof initial;
export function restore(raw: string | null) {
  if (raw === null) return initial;
  check(raw.length < 60000);
  const data: State = JSON.parse(raw);
  check(data.version === 1 && typeof data.cutoff === "string");
  deadline(settings.businessCalendar[0], data.cycle, data.cutoff);
  review(data.actions, data.cycle);
  return data;
}
export function csv(rows: unknown[][]) {
  return rows
    .map((row) =>
      row
        .map(
          (cell) =>
            '"' +
            String(cell ?? "")
              .replace(/^(?=\s*[=+@-]|[\t\r\n])/, "'")
              .replaceAll('"', '""') +
            '"',
        )
        .join(","),
    )
    .join("\r\n");
}
export function download(rows: unknown[][]) {
  const a = document.createElement("a");
  a.download = "settleiq-synthetic.csv";
  a.href = URL.createObjectURL(
    new Blob([csv(rows)], { type: "text/csv;charset=utf-8" }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
