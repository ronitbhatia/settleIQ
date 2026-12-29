import { useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Copy, ClipboardCheck, ScanSearch, X } from "lucide-react";
import {
  explain,
  fields,
  labels,
  proposal,
  review,
  type Review,
  type Case,
} from "./domain";
import { Badge, stamp, urgency } from "./views";
export function Modal({
  title,
  button,
  children,
  primary = false,
}: {
  title: string;
  button: ReactNode;
  children: ReactNode;
  primary?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        className={primary ? "primary" : ""}
        onClick={() => ref.current?.showModal()}
      >
        {button}
      </button>
      <dialog aria-label={title} ref={ref}>
        <div className="between">
          <h2>{title}</h2>
          <button aria-label="Cancel" onClick={() => ref.current?.close()}>
            <X />
          </button>
        </div>
        {children}
      </dialog>
    </>
  );
}
type Events = ReturnType<typeof review>["events"];
export function Audit({ events, id }: { events: Events; id?: string }) {
  return (
    <section className="panel">
      <h2>Local review history</h2>
      <p>
        Browser event time (UTC) · This history can be reset or edited locally.
      </p>
      {!events.length && <p className="empty">No review actions yet.</p>}
      {events.map(
        (e, i) =>
          (!id || id === e.id) && (
            <article key={i}>
              <small>
                #{i + 1} · {e.at.replace("T", " ")} · Demo analyst
              </small>
              <h3>
                <a href={"#/case/" + e.id + "?from=audit"}>{e.id}</a> ·{" "}
                {e.action} · {e.previous} → {e.next}
              </h3>
              {e.delta}
              <p>{e.reason}</p>
            </article>
          ),
      )}
    </section>
  );
}
export function Detail({
  x,
  back,
  events,
  act,
  notify,
}: {
  x: Case;
  back: string;
  events: Events;
  act: (a: Review) => void;
  notify: (s: string) => void;
}) {
  const [ref, setRef] = useState(""),
    [reason, setReason] = useState(""),
    [error, setError] = useState("");
  const { r, original, flags } = x,
    model = explain(x),
    raw = fields(original.r);
  const make = (kind: Review["kind"]) => ({
    kind,
    id: r.id,
    at: new Date().toISOString(),
  });
  return (
    <>
      <div className="between">
        <a href={"#/" + back}>
          <ArrowLeft />
          Back to {back.split("?")[0]}
        </a>
        <div className="inline">
          {x.state === "Open" && (
            <button onClick={() => act(make("Acknowledge"))}>
              Acknowledge
            </button>
          )}
          {!!flags.length && (
            <Modal
              primary
              title="Verify simulated correction"
              button={
                <>
                  <ClipboardCheck />
                  Record simulated correction
                </>
              }
            >
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  try {
                    act({ ...make("Correct"), ref, reason: reason.trim() });
                    e.currentTarget.closest("dialog")?.close();
                  } catch (err) {
                    setError((err as Error).message);
                  }
                }}
              >
                <p>
                  {r.id} · Check the changes below. Original source fields will
                  be preserved.
                </p>
                {!!x.siblings.length && (
                  <label>
                    New unique reference (shared with {x.siblings.join(", ")})
                    <input
                      required
                      maxLength={32}
                      value={ref}
                      onChange={(e) => setRef(e.target.value)}
                    />
                  </label>
                )}
                {proposal(x, ref).changes.map((c) => (
                  <p key={c.field}>
                    {c.field}{" "}
                    <strong>
                      {c.from ?? "Missing"} → {c.to || "…"}
                    </strong>
                  </p>
                ))}
                <label>
                  Review reason
                  <textarea
                    required
                    maxLength={300}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </label>
                <p role="alert">{error}</p>
                <button className="primary">Confirm verified correction</button>
              </form>
            </Modal>
          )}
        </div>
      </div>
      <h3 className="inline">
        {r.counterparty} · {r.ticker} <Badge value={x.state} />
        <Badge value={x.severity} />
      </h3>
      <p>
        Trade date {r.tradeDate} · Due {stamp(x.due)} London · {urgency(x)}
      </p>
      <div className="split">
        <section className="panel">
          <h2>Source comparison</h2>
          <p>
            Prices in minor units. Highlighted fields support current flags.
          </p>
          <table className="fields">
            <thead>
              <tr>
                <th>Field</th>
                <th>Source</th>
                <th>Effective</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(fields(r)).map(([path, v]) => (
                <tr
                  key={path}
                  id={path}
                  tabIndex={-1}
                  className={
                    flags.some((f) => f.evidencePaths.includes(path))
                      ? "highlight"
                      : ""
                  }
                >
                  <td>{path}</td>
                  <td>{raw[path as keyof typeof raw] ?? "Missing"}</td>
                  <td>{v ?? "Missing"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {x.state === "Resolved" && (
            <p>
              Previous flags ·{" "}
              {original.flags.map((f) => labels[f.code]).join(", ")}
            </p>
          )}
        </section>
        <section className="panel">
          <h2 className="inline">
            <ScanSearch />
            Rules-based analysis
          </h2>
          <p>{model.summary}</p>
          {model.flags.map((f, i) => (
            <article key={f.code}>
              <b>{f.code}</b>
              <p>
                Expected {f.expected} · Observed {f.observed}
              </p>
              {f.evidencePaths.map((path) => (
                <button
                  className="plain"
                  key={path}
                  onClick={() => document.getElementById(path)?.focus()}
                >
                  {path}
                </button>
              ))}
              <p>{model.suggestedActions[i].text}</p>
            </article>
          ))}
          {x.siblings.map((id) => (
            <a
              key={id}
              href={"#/case/" + id + "?from=" + encodeURIComponent(back)}
            >
              Compare {id}
            </a>
          ))}
          {!!flags.length && (
            <>
              <h3>Draft only</h3>
              <p>{model.draftMessage}</p>
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(model.draftMessage);
                    notify("Draft copied");
                  } catch {
                    notify(
                      "Clipboard unavailable. Select the draft to copy manually.",
                    );
                  }
                }}
              >
                <Copy />
                Copy draft
              </button>
            </>
          )}
          <p>{model.limitations}</p>
        </section>
      </div>
      {events.some((e) => e.id === r.id) && <Audit events={events} id={r.id} />}
    </>
  );
}
