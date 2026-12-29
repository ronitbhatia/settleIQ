import { createRoot } from "react-dom/client";
import { useState, useEffect, useRef } from "react";
import {
  LayoutDashboard,
  ListFilter,
  TableProperties,
  GitCompareArrows,
  History,
  BookOpen,
  CalendarDays,
  RotateCcw,
  Menu,
  Layers,
  FlaskConical,
  ChevronRight,
} from "lucide-react";
import { initial, key, restore, type State } from "./data";
import { metrics, review, settings } from "./domain";
import { Overview, Simulator, Browser } from "./views";
import { Detail, Audit, Modal } from "./detail";
import "./style.css";
const nav = [
  ["overview", "Overview", LayoutDashboard],
  ["queue", "Exception queue", ListFilter],
  ["trades", "Trade explorer", TableProperties],
  ["simulator", "T+1 simulator", GitCompareArrows],
  ["audit", "Audit log", History],
  ["methodology", "Methodology", BookOpen],
] as const;
function load() {
  try {
    return { state: restore(localStorage.getItem(key)), warning: "" };
  } catch {
    return {
      state: initial,
      warning:
        "Saved data unavailable or invalid. Baseline restored. Reset demo to clear saved data.",
    };
  }
}
function App() {
  const [{ state, warning }, save] = useState(load);
  const [hash, route] = useState(location.hash),
    [open, toggle] = useState(false),
    [message, notify] = useState("");
  const timer = useRef(0);
  function toast(s: string) {
    notify(s);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => notify(""), 3500);
  }
  const [path, query] = hash.slice(2).split("?"),
    params = new URLSearchParams(query);
  const { actions, cycle, cutoff } = state,
    { list, events } = review(actions, cycle),
    m = metrics(list);
  const x = list.find((v) => path === "case/" + v.r.id);
  const active = nav.find(([p]) => p === (path || "overview"));
  const from = params.get("from") || "";
  const title =
    x?.r.id ??
    (path === "simulator"
      ? "T+1 vs T+2 readiness simulator"
      : (active?.[1] ?? "Page unavailable"));
  useEffect(() => {
    const change = () => {
      route(location.hash);
      toggle(false);
    };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  useEffect(() => {
    document.title = title + " · SettleIQ";
    window.scrollTo(0, 0);
    document.querySelector("h1")?.focus();
  }, [title]);
  function update(next: State, msg: string) {
    review(next.actions, next.cycle);
    try {
      if (next === initial) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(next));
      save({ state: next, warning: "" });
    } catch {
      save({
        state: next,
        warning: "Storage unavailable. Changes are session-only.",
      });
    }
    toast(msg);
  }
  const modified = actions.length || cycle !== 1 || cutoff !== initial.cutoff;
  return (
    <>
      <aside
        id="navigation"
        onKeyDown={(e) => {
          if (open && e.key === "Escape") {
            toggle(false);
            document.querySelector<HTMLButtonElement>("header button")?.focus();
          }
        }}
        className={open ? "expanded" : ""}
      >
        <div className="brand">
          <Layers size={30} />
          <span>
            Settle<em>IQ</em>
          </span>
        </div>
        <nav>
          <small>WORKSPACE</small>
          {nav.map(([p, name, Icon], i) => (
            <div key={p}>
              {i === 4 && <small>GOVERNANCE</small>}
              <a
                href={"#/" + p}
                aria-current={active?.[0] === p ? "page" : undefined}
                onClick={() => toggle(false)}
              >
                <Icon size={18} />
                {name}
                {i === 1 && <b>{m.unresolved}</b>}
              </a>
            </div>
          ))}
        </nav>
        <div className="demo">
          <strong>
            <FlaskConical size={17} />
            Demo environment
          </strong>
          Independent portfolio POC · Synthetic data · No live trades
        </div>
        <div className="user">
          <b>DA</b>
          <div>
            Demo analyst<span>Operations</span>
          </div>
        </div>
      </aside>
      <div className="workspace">
        <header>
          <button
            className="mobile"
            aria-controls="navigation"
            aria-expanded={open}
            aria-label="Menu"
            onClick={() => {
              toggle(!open);
              if (!open)
                requestAnimationFrame(() =>
                  document.querySelector<HTMLElement>("nav a")?.focus(),
                );
            }}
          >
            <Menu />
          </button>
          <div className="crumb">
            Operations <ChevronRight size={15} />
            <b>{x ? "Record detail" : active?.[1]}</b>
          </div>
          <div className="clock">
            <CalendarDays size={16} />
            {settings.asOf.slice(8, 10)} Oct {settings.asOf.slice(0, 4)} ·{" "}
            {settings.asOf.slice(11, 16)} London
          </div>
          <div
            className="cycle"
            role="group"
            aria-label="Illustrative queue cycle"
          >
            {[1, 2].map((c) => (
              <button
                key={c}
                aria-pressed={c === cycle}
                onClick={() =>
                  update({ ...state, cycle: c }, "Queue cycle updated")
                }
              >
                T+{c}
              </button>
            ))}
          </div>
          <Modal
            title="Reset demo?"
            button={
              <>
                <RotateCcw />
                Reset demo
              </>
            }
          >
            <p>
              Clear local reviews and audit history, and restore the original
              scenario?
            </p>
            <button
              className="primary"
              onClick={(e) => {
                e.currentTarget.closest("dialog")?.close();
                update(initial, "Baseline restored");
                location.hash = "/overview";
              }}
            >
              Confirm reset
            </button>
          </Modal>
        </header>
        <main>
          <small className="mobile">
            Independent portfolio POC · Synthetic data · No live trades
          </small>
          <div className="between heading">
            <div>
              <h1 tabIndex={-1}>{title}</h1>
              {active?.[0] === "overview" && (
                <p>
                  UK equities · Post-trade reconciliation and settlement
                  readiness
                </p>
              )}
            </div>
            <span className="scenario">
              <i />
              {modified ? "Modified" : "Baseline"} scenario
            </span>
          </div>
          {warning && <p role="alert">{warning}</p>}
          {active?.[0] === "overview" ? (
            <Overview list={list} cutoff={cutoff} />
          ) : path === "queue" || path === "trades" ? (
            <Browser list={list} trades={path === "trades"} params={params} />
          ) : path === "simulator" ? (
            <Simulator
              cutoff={cutoff}
              set={(c) => update({ ...state, cutoff: c }, "Simulation updated")}
            />
          ) : path === "audit" ? (
            <Audit events={events} />
          ) : path === "methodology" ? (
            <Method />
          ) : x ? (
            <Detail
              key={x.r.id}
              x={x}
              events={events}
              notify={toast}
              back={
                /^(queue|trades|overview)(\?|$)/.test(from) ? from : "queue"
              }
              act={(a) =>
                update(
                  { ...state, actions: [...actions, a] },
                  a.kind === "Correct"
                    ? "Correction recorded and checks rerun"
                    : "Acknowledged · Flags remain active",
                )
              }
            />
          ) : (
            <a href="#/overview">Return to overview</a>
          )}
          <footer>
            Frozen snapshot · Illustrative queue cutoff {settings.cutoffLocal}{" "}
            Europe/London (UTC+01:00) · Synthetic records only
          </footer>
        </main>
        <div role="status" className={message ? "toast" : ""}>
          {message}
        </div>
      </div>
    </>
  );
}
function Method() {
  return (
    <section className="panel method">
      <h2>Why review earlier?</h2>
      <p>
        A shorter settlement window leaves less time to reconcile allocations,
        confirmations and standing settlement instructions. This independent
        example models fictional UK equities. It makes no assumptions about any
        firm’s processes.
      </p>
      <h2>Record checks and readiness</h2>
      <p>
        Compare allocated quantity, price in integer minor units and currency
        against execution. Flag absent allocations, pending confirmations,
        missing SSI and every record sharing a reference. Multiple hits form one
        case. Currencies are never summed.
      </p>
      <p>
        Validation readiness = records with zero current flags ÷ all records ×
        100. Acknowledgement leaves flags active. Verified simulated corrections
        trigger revalidation, including linked duplicates. Resolved counts
        previously flagged records that now pass.
      </p>
      <h2>Priority and time</h2>
      <p>
        Missing SSI, duplicate references and missing allocations are blockers.
        At 60 minutes or less, blockers are critical and other exceptions high.
        Earlier, blockers are high and others medium. At or past deadline all
        unresolved cases are critical.
      </p>
      <p>
        T+1 and T+2 advance one or two supplied business dates. The calendar
        covers 11–15 October 2027 only, with a fixed London offset and no
        holiday inference. The illustrative cutoff has no market or regulatory
        standing. Simulator percentages include unknowns in the denominator.
        Baseline ready times are hypotheses independent of review actions.
        Neither metric measures actual settlement or compliance.
      </p>
      <h2>Data and assistant provenance</h2>
      <p>
        Static React and TypeScript on synthetic bundled data. Local browser
        history is resettable. The assistant uses rule templates with field
        references. No AI model, backend, .NET service or external transmission
        is involved.
      </p>
      <h2>Public context</h2>
      <p>
        <a href="https://www.fca.org.uk/markets/about-t1-settlement">
          FCA · UK T+1 transition
        </a>{" "}
        ·{" "}
        <a href="https://www.fca.org.uk/news/blogs/t1-settlement-are-firms-ready-2027">
          FCA · Operational readiness
        </a>{" "}
        ·{" "}
        <a href="https://acceleratedsettlement.co.uk/tplusoneimplementationtoolkit/">
          Accelerated Settlement Taskforce · Toolkit
        </a>
      </p>
    </section>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
