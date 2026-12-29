import { useState, type ReactNode } from "react";
import {
  ArrowRight,
  ChevronRight,
  TriangleAlert,
  Clock3,
  Files,
  CircleCheck,
  Inbox,
  Download,
  ArrowUpDown,
  Search,
  RotateCcw,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
import {
  labels,
  metrics,
  simulate,
  settings,
  fields,
  deadline,
  type Case,
  type Code,
} from "./domain";
import { download } from "./data";
export const codes = Object.keys(labels) as Code[];
export const stamp = (iso: string) =>
  iso.slice(8, 10) + " Oct " + iso.slice(11, 16);
export const urgency = (x: Case) =>
  x.minutes === 0
    ? "Due now"
    : Math.abs(x.minutes) + " min " + (x.minutes < 0 ? "overdue" : "left");
export const reasons = (x: Case) =>
  x.flags.map((f) => labels[f.code]).join(" · ");
export function Badge({ value }: { value: string }) {
  return value ? (
    <span className={"badge " + value}>
      {value === "Critical" ? (
        <TriangleAlert size={13} />
      ) : value === "High" ? (
        <ArrowUp size={13} />
      ) : (
        <i />
      )}
      {value}
    </span>
  ) : (
    <>—</>
  );
}
export function Table({
  children,
  name,
}: {
  children: ReactNode;
  name: string;
}) {
  return (
    <div className="scroll" tabIndex={0} role="region" aria-label={name}>
      <table>{children}</table>
    </div>
  );
}
const rank = ["Critical", "High", "Medium", ""];
function sortPriority(a: Case, b: Case) {
  return (
    rank.indexOf(a.severity) - rank.indexOf(b.severity) ||
    a.due.localeCompare(b.due) ||
    a.r.id.localeCompare(b.r.id)
  );
}
const caseUrl = (id: string) =>
  "#/case/" +
  id +
  "?from=" +
  encodeURIComponent(location.hash.slice(2) || "overview");
function Rows({
  rows,
  trades = false,
  sort = "",
  change,
}: {
  rows: Case[];
  trades?: boolean;
  sort?: string;
  change?: (v: string) => void;
}) {
  function heading(label: string, id: string) {
    const active = sort.replace("-", "") === id;
    const Icon = active
      ? sort.startsWith("-")
        ? ArrowDown
        : ArrowUp
      : ArrowUpDown;
    return (
      <th
        aria-sort={
          active
            ? sort.startsWith("-")
              ? "descending"
              : "ascending"
            : undefined
        }
      >
        {change ? (
          <button
            className="plain"
            onClick={() => change(sort === id ? "-" + id : id)}
          >
            {label}
            <Icon size={13} />
          </button>
        ) : (
          label
        )}
      </th>
    );
  }
  return rows.length ? (
    <Table name="Records">
      <thead>
        <tr>
          {heading("Record ID", "id")}
          <th>Counterparty</th>
          <th>Ticker</th>
          {trades && (
            <>
              <th>Execution</th>
              <th>Allocation</th>
              <th>Confirmation</th>
              <th>SSI</th>
            </>
          )}
          <th>Exception</th>
          {heading("Severity", "priority")}
          <th>Deadline</th>
          <th>State</th>
          <th aria-label="Review" />
        </tr>
      </thead>
      <tbody>
        {rows.map((x) => {
          const { r } = x;
          const amount = (v: typeof r.allocation) =>
            v.quantity === null
              ? "Missing"
              : v.quantity + " × " + v.priceMinor + " " + v.currency;
          return (
            <tr key={r.id}>
              <td>
                <a href={caseUrl(r.id)}>{r.id}</a>
              </td>
              <td>{r.counterparty}</td>
              <td>{r.ticker}</td>
              {trades && (
                <>
                  <td>{amount(r.execution)}</td>
                  <td>{amount(r.allocation)}</td>
                  <td>{r.confirmationStatus}</td>
                  <td>{r.ssiStatus}</td>
                </>
              )}
              <td>
                {reasons(x) ||
                  (x.state === "Resolved"
                    ? "Previous · " +
                      x.original.flags.map((f) => labels[f.code]).join(", ")
                    : "—")}
              </td>
              <td>
                <Badge value={x.severity} />
              </td>
              <td>
                <span className="inline">
                  <Clock3 size={14} />
                  {urgency(x)}
                </span>
              </td>
              <td>
                <Badge value={x.state} />
              </td>
              <td>
                <a href={caseUrl(r.id)} aria-label={"Review " + r.id}>
                  <ChevronRight size={17} />
                </a>
              </td>
            </tr>
          );
        })}
      </tbody>
    </Table>
  ) : (
    <p className="empty">No matching records.</p>
  );
}
export function Browser({
  list,
  trades,
  params,
}: {
  list: Case[];
  trades: boolean;
  params: URLSearchParams;
}) {
  const path = trades ? "trades" : "queue";
  const read = (k: string) => params.get(k) || "";
  function update(k: string, v: string) {
    if (v) params.set(k, v);
    else params.delete(k);
    history.replaceState(
      null,
      "",
      "#/" + path + (params.size ? "?" + params : ""),
    );
    window.dispatchEvent(new Event("hashchange"));
  }
  const filters = {
    severity: rank.slice(0, 3),
    state: ["Open", "Acknowledged", "Resolved", ...(trades ? ["Clean"] : [])],
    reason: codes.map((c) => labels[c]),
  };
  const get = (k: keyof typeof filters) =>
    filters[k].includes(read(k)) ? read(k) : "";
  const sort = read("sort") || (trades ? "id" : "priority");
  const rows = list
    .filter(
      (x) =>
        (trades ||
          (x.state !== "Clean" && (get("state") || x.state !== "Resolved"))) &&
        (!get("state") || x.state === get("state")) &&
        (!get("severity") || x.severity === get("severity")) &&
        (!get("reason") ||
          (x.flags.length ? x.flags : x.original.flags).some(
            (f) => labels[f.code] === get("reason"),
          )) &&
        [x.r.id, x.r.ticker, x.r.counterparty]
          .join(" ")
          .toLowerCase()
          .includes(read("q").toLowerCase().trim()),
    )
    .sort(
      (a, b) =>
        (sort.endsWith("id")
          ? a.r.id.localeCompare(b.r.id)
          : sortPriority(a, b)) * (sort.startsWith("-") ? -1 : 1),
    );
  const count = [
    get("severity"),
    get("state"),
    get("reason"),
    read("q"),
  ].filter(Boolean).length;
  const m = metrics(list);
  function exportRows() {
    download([
      [
        "ID",
        "Counterparty",
        "Ticker",
        "Trade date",
        ...Object.keys(fields(rows[0].r)),
        "Flags",
        "Severity",
        "Deadline",
        "State",
      ],
      ...rows.map((x) => [
        x.r.id,
        x.r.counterparty,
        x.r.ticker,
        x.r.tradeDate,
        ...Object.values(fields(x.r)),
        reasons(x),
        x.severity,
        x.due,
        x.state,
      ]),
    ]);
  }
  return (
    <>
      <p>
        {trades
          ? "Effective values · Quantity × unit price in minor currency units"
          : "Unresolved by default · Choose Resolved to see reviewed cases"}{" "}
        · {m.flags} rule hits · {m.acknowledged} acknowledged · {m.resolved}{" "}
        resolved
      </p>
      <section>
        <div className="filters">
          <label className="search">
            <Search size={16} />
            <input
              aria-label="Search records"
              placeholder="ID, ticker or counterparty"
              value={read("q")}
              onChange={(e) => update("q", e.target.value)}
            />
          </label>
          {(Object.keys(filters) as (keyof typeof filters)[]).map((k) => (
            <select
              key={k}
              aria-label={k}
              value={get(k)}
              onChange={(e) => update(k, e.target.value)}
            >
              <option value="">
                {k === "severity"
                  ? "All severities"
                  : k === "reason"
                    ? "All reasons"
                    : trades
                      ? "All states"
                      : "Unresolved"}
              </option>
              {filters[k].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          ))}
          <a href={"#/" + path}>Clear filters ({count})</a>
        </div>
        <div className="between pad">
          <b>{rows.length} records</b>
          <button disabled={!rows.length} onClick={exportRows}>
            <Download />
            Export CSV ({rows.length})
          </button>
        </div>
        <Rows
          rows={rows}
          trades={trades}
          sort={sort}
          change={(v) => update("sort", v)}
        />
      </section>
    </>
  );
}
function Comparison({
  cutoff,
  full = false,
}: {
  cutoff: string;
  full?: boolean;
}) {
  const cycles = [1, 2].map((c) => simulate(c, cutoff));
  return (
    <>
      <div className="legend">
        {["On time", "Late", "Unknown"].map((s, i) => (
          <span key={s}>
            <i className={"dot c" + i} />
            {s}
          </span>
        ))}
      </div>
      <div className={full ? "split" : ""}>
        {cycles.map((c) => (
          <div className="barGroup" key={c.cycle}>
            <div className="between">
              <strong>T+{c.cycle}</strong>
              <small>{stamp(c.deadline)} London</small>
            </div>
            <div className="stack" aria-hidden>
              {[c.onTime, c.late, c.unknown].map((v, i) => (
                <div key={i} className={"c" + i} style={{ flex: v }}>
                  {v || ""}
                </div>
              ))}
            </div>
            {full &&
              [c.onTime, c.late, c.unknown].map((v, i) => (
                <p key={i}>
                  {["On time", "Late", "Unknown"][i]}{" "}
                  <b>
                    {v} ({((100 * v) / c.rows.length).toFixed(1)}%)
                  </b>
                </p>
              ))}
            {!full && (
              <span className="sr">
                {c.onTime} on time, {c.late} late, {c.unknown} unknown
              </span>
            )}
          </div>
        ))}
      </div>
      <p className="difference">
        {cycles[0].late - cycles[1].late} more late under T+1 ·{" "}
        {cycles[0].rows.length} hypothetical ready times
      </p>
    </>
  );
}
export function Overview({ list, cutoff }: { list: Case[]; cutoff: string }) {
  const m = metrics(list);
  const cards = [
    ["Total records", m.totalRecords, Files, "trades", "blue"],
    ["Unresolved", m.unresolved, Inbox, "queue", "amber"],
    ["Critical", m.critical, TriangleAlert, "queue?severity=Critical", "red"],
    [
      "Validation readiness",
      m.readinessPct.toFixed(1) + "%",
      CircleCheck,
      "trades",
      "teal",
    ],
  ] as const;
  const counts = codes
    .map((code) => ({
      code,
      n: list.filter((x) => x.flags.some((f) => f.code === code)).length,
    }))
    .sort((a, b) => b.n - a.n);
  return (
    <>
      <div className="kpis">
        {cards.map(([name, n, Icon, url, color]) => (
          <a className={"card " + color} href={"#/" + url} key={name}>
            <span>{name}</span>
            <strong>{n}</strong>
            <div>
              <Icon size={21} />
            </div>
          </a>
        ))}
      </div>
      <div className="charts">
        <section className="panel">
          <div className="between">
            <h2>Exceptions by reason</h2>
            <small>{m.flags} rule hits</small>
          </div>
          <div className="reasons">
            {counts.map(({ code, n }) => (
              <a
                key={code}
                href={"#/queue?reason=" + encodeURIComponent(labels[code])}
              >
                <span>{labels[code]}</span>
                <div>
                  <div
                    style={{
                      width: (100 * n) / Math.max(1, counts[0].n) + "%",
                    }}
                  />
                </div>
                <b>{n}</b>
              </a>
            ))}
          </div>
        </section>
        <section className="panel">
          <div className="between">
            <h2>Scenario readiness</h2>
            <a href="#/simulator">
              Simulator <ArrowRight />
            </a>
          </div>
          <Comparison cutoff={cutoff} />
        </section>
      </div>
      <section>
        <div className="between pad">
          <h2>Priority queue</h2>
          <a href="#/queue">
            View all {m.unresolved} <ArrowRight />
          </a>
        </div>
        <Rows
          rows={list
            .filter((x) => x.flags.length)
            .sort(sortPriority)
            .slice(0, 5)}
        />
      </section>
    </>
  );
}
export function Simulator({
  cutoff,
  set,
}: {
  cutoff: string;
  set: (c: string) => void;
}) {
  const [input, edit] = useState(cutoff);
  const [a, b] = [1, 2].map((c) => simulate(c, cutoff));
  return (
    <>
      <p>
        Baseline hypotheses only. Review actions and the queue cycle do not
        change this comparison. Readiness by the illustrative cutoff counts as
        on time, including equality. Missing times stay unknown.
      </p>
      <section className="panel">
        <form
          className="inline"
          onSubmit={(e) => {
            e.preventDefault();
            deadline(settings.businessCalendar[0], 1, input);
            set(input);
          }}
        >
          <label>
            Illustrative cutoff · London{" "}
            <input
              type="time"
              required
              value={input}
              onChange={(e) => edit(e.target.value)}
            />
          </label>
          <button className="primary">Apply</button>
          <button
            type="button"
            onClick={() => {
              edit(settings.cutoffLocal);
              set(settings.cutoffLocal);
            }}
          >
            <RotateCcw />
            Reset cutoff
          </button>
        </form>
        <Comparison full cutoff={cutoff} />
      </section>
      <section>
        <h2 className="pad">Hypothetical readiness · London (UTC+01:00)</h2>
        <Table name="Simulated outcomes">
          <thead>
            <tr>
              {[
                "Record",
                "Ready at",
                "T+1 deadline",
                "T+1 result",
                "T+2 deadline",
                "T+2 result",
              ].map((t) => (
                <th key={t}>{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {a.rows.map((r, i) => (
              <tr key={r.id}>
                <td>{r.id}</td>
                <td>{r.ready ? stamp(r.ready) : "Unknown"}</td>
                <td>{stamp(r.due)}</td>
                <td>
                  <Badge value={r.result} />
                </td>
                <td>{stamp(b.rows[i].due)}</td>
                <td>
                  <Badge value={b.rows[i].result} />
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </section>
    </>
  );
}
