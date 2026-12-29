import seed from "../fixtures/demo.json";
export const { settings } = seed;
export const records = seed.records.map(
  ({
    id,
    ticker,
    counterparty,
    execution,
    allocation,
    tradeDate,
    ssiStatus,
    confirmationStatus,
  }) => ({
    id,
    ticker,
    counterparty,
    execution,
    allocation,
    tradeDate,
    ssiStatus,
    confirmationStatus,
  }),
);
export type Trade = (typeof records)[number];
export const labels = {
  MISSING_SSI: "Missing SSI",
  DUPLICATE_REFERENCE: "Duplicate reference",
  MISSING_ALLOCATION: "Missing allocation",
  PENDING_CONFIRMATION: "Pending confirmation",
  QUANTITY_MISMATCH: "Quantity mismatch",
  PRICE_MISMATCH: "Price mismatch",
  CURRENCY_MISMATCH: "Currency mismatch",
};
export type Code = keyof typeof labels;
export function check(ok: unknown, message = "Invalid scenario"): asserts ok {
  if (!ok) throw Error(message);
}
function date(s: string) {
  check(
    /^\d{4}-\d\d-\d\d$/.test(s) &&
      Number.isFinite(Date.parse(s)) &&
      new Date(s).toISOString().startsWith(s),
    "Invalid date",
  );
}
export function time(s: string) {
  check(
    typeof s === "string" &&
      /^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{3})?(Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(
        s,
      ) &&
      Number.isFinite(Date.parse(s)),
    "Invalid timestamp",
  );
  date(s.slice(0, 10));
  return Date.parse(s);
}
export function deadline(
  day: string,
  cycle: number,
  cutoff = settings.cutoffLocal,
  calendar = settings.businessCalendar,
) {
  calendar.forEach((d, i) => {
    date(d);
    check(!i || d > calendar[i - 1]);
  });
  const i = calendar.indexOf(day);
  check(
    i >= 0 && [1, 2].includes(cycle) && calendar[i + cycle],
    "Outside supplied business calendar",
  );
  check(
    typeof cutoff === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(cutoff),
    "Use HH:mm between 00:00 and 23:59",
  );
  return calendar[i + cycle] + "T" + cutoff + ":00" + settings.calendarOffset;
}
export function priority(codes: Code[], minutes: number) {
  const blocker = codes.some((c) =>
    ["MISSING_SSI", "DUPLICATE_REFERENCE", "MISSING_ALLOCATION"].includes(c),
  );
  return !codes.length
    ? ""
    : minutes <= 0 || (minutes <= 60 && blocker)
      ? "Critical"
      : minutes <= 60 || blocker
        ? "High"
        : "Medium";
}
export function evaluate(rows: Trade[], cycle = 1, asOf = settings.asOf) {
  check(new Set(rows.map((r) => r.id)).size === rows.length, "Duplicate ID");
  return rows.map((r) => {
    const { execution: e, allocation: a } = r;
    check(
      /^TRD-\d{3}$/.test(r.id) &&
        typeof r.id === "string" &&
        e.executionRef &&
        e.currency &&
        Number.isSafeInteger(e.quantity) &&
        Number.isSafeInteger(e.priceMinor) &&
        e.priceMinor >= 0 &&
        Number.isSafeInteger(e.quantity * e.priceMinor),
    );
    check(
      a.quantity === null
        ? a.priceMinor === null && a.currency === null
        : Number.isSafeInteger(a.quantity) &&
            a.priceMinor !== null &&
            a.priceMinor >= 0 &&
            Number.isSafeInteger(a.priceMinor) &&
            a.currency,
    );
    check(
      ["valid", "missing"].includes(r.ssiStatus) &&
        ["confirmed", "pending"].includes(r.confirmationStatus),
    );
    const siblings = rows
      .filter(
        (x) => x.id !== r.id && x.execution.executionRef === e.executionRef,
      )
      .map((x) => x.id);
    const due = deadline(r.tradeDate, cycle),
      minutes = (time(due) - time(asOf)) / 60000;
    const flags: {
      code: Code;
      expected: string;
      observed: string;
      evidencePaths: string[];
      step: string;
    }[] = [];
    function add(
      code: Code,
      expected: unknown,
      observed: unknown,
      step: string,
      ...paths: string[]
    ) {
      flags.push({
        code,
        expected: String(expected),
        observed: String(observed ?? "Missing"),
        step,
        evidencePaths: paths,
      });
    }
    if (a.quantity === null)
      add(
        "MISSING_ALLOCATION",
        e.quantity,
        null,
        "Verify the allocation against all execution fields.",
        "execution.quantity",
        "allocation.quantity",
      );
    else if (e.quantity !== a.quantity)
      add(
        "QUANTITY_MISMATCH",
        e.quantity,
        a.quantity,
        "Check allocated units against executed units.",
        "execution.quantity",
        "allocation.quantity",
      );
    if (a.priceMinor !== null && e.priceMinor !== a.priceMinor)
      add(
        "PRICE_MISMATCH",
        e.priceMinor,
        a.priceMinor,
        "Verify price per unit in minor units.",
        "execution.priceMinor",
        "allocation.priceMinor",
      );
    if (a.currency !== null && e.currency !== a.currency)
      add(
        "CURRENCY_MISMATCH",
        e.currency,
        a.currency,
        "Check both currency codes.",
        "execution.currency",
        "allocation.currency",
      );
    if (r.ssiStatus === "missing")
      add(
        "MISSING_SSI",
        "valid",
        r.ssiStatus,
        "Verify standing settlement instructions (SSI) for this counterparty.",
        "ssiStatus",
      );
    if (r.confirmationStatus === "pending")
      add(
        "PENDING_CONFIRMATION",
        "confirmed",
        r.confirmationStatus,
        "Check the confirmation against the execution.",
        "confirmationStatus",
      );
    if (siblings.length)
      add(
        "DUPLICATE_REFERENCE",
        "Unique reference",
        e.executionRef + " shared with " + siblings.join(", "),
        "Compare the linked records and verify a unique reference.",
        "execution.executionRef",
      );
    return {
      r,
      flags,
      siblings,
      due,
      minutes,
      severity: priority(
        flags.map((f) => f.code),
        minutes,
      ),
    };
  });
}
export type Review = {
  id: string;
  at: string;
  kind: "Acknowledge" | "Correct";
  reason?: string;
  ref?: string;
};
export function snapshot(
  rows: Trade[],
  ack: string[],
  cycle = 1,
  source: Trade[] = records,
) {
  const original = evaluate(source);
  return evaluate(rows, cycle).map((x, i) => ({
    ...x,
    original: original[i],
    state: x.flags.length
      ? ack.includes(x.r.id)
        ? "Acknowledged"
        : "Open"
      : original[i].flags.length
        ? "Resolved"
        : "Clean",
  }));
}
export type Case = ReturnType<typeof snapshot>[number];
export function metrics(list: Case[]) {
  const totalRecords = list.length,
    clean = list.filter((x) => !x.flags.length).length;
  const count = (s: string) =>
    list.filter((x) => x.severity === s || x.state === s).length;
  return {
    totalRecords,
    clean,
    unresolved: totalRecords - clean,
    flags: list.reduce((n, x) => n + x.flags.length, 0),
    readinessPct: totalRecords ? +((100 * clean) / totalRecords).toFixed(1) : 0,
    acknowledged: count("Acknowledged"),
    resolved: count("Resolved"),
    critical: count("Critical"),
    high: count("High"),
    medium: count("Medium"),
  };
}
export function fields({ execution: e, allocation: a, ...r }: Trade) {
  return {
    "execution.executionRef": e.executionRef,
    "execution.quantity": e.quantity,
    "allocation.quantity": a.quantity,
    "execution.priceMinor": e.priceMinor,
    "allocation.priceMinor": a.priceMinor,
    "execution.currency": e.currency,
    "allocation.currency": a.currency,
    confirmationStatus: r.confirmationStatus,
    ssiStatus: r.ssiStatus,
  };
}
export function proposal(x: Case, ref = "") {
  const { r } = x,
    { quantity, priceMinor, currency } = r.execution;
  const updated = {
    ...r,
    execution: {
      ...r.execution,
      executionRef: x.siblings.length ? ref : r.execution.executionRef,
    },
    allocation: { quantity, priceMinor, currency },
    ssiStatus: "valid",
    confirmationStatus: "confirmed",
  };
  const changes = Object.entries(fields(updated)).flatMap(([field, to]) => {
    const from = fields(r)[field as keyof ReturnType<typeof fields>];
    return from === to ? [] : [{ field, from, to }];
  });
  return { updated, changes };
}
export function review(actions: Review[], cycle = 1) {
  check(
    Array.isArray(actions) &&
      actions.length <= records.length * 2 &&
      [1, 2].includes(cycle),
  );
  let rows: Trade[] = records;
  const ack: string[] = [];
  let list = snapshot(rows, ack, cycle);
  const events: {
    id: string;
    at: string;
    action: string;
    reason: string;
    delta: string;
    previous: string;
    next: string;
  }[] = [];
  for (const a of actions) {
    time(a.at);
    const x = list.find((v) => v.r.id === a.id);
    check(x?.flags.length, "No active exception");
    let delta = "";
    if (a.kind === "Acknowledge") {
      check(
        x.state === "Open" && a.reason === undefined && a.ref === undefined,
      );
      ack.push(a.id);
    } else {
      check(
        a.kind === "Correct" &&
          typeof a.reason === "string" &&
          a.reason.trim() &&
          a.reason.length <= 300,
        "Enter a review reason",
      );
      check(a.ref === undefined || typeof a.ref === "string");
      if (x.siblings.length)
        check(
          a.ref &&
            /^[A-Z0-9-]{1,32}$/.test(a.ref) &&
            !rows.some((r) => r.execution.executionRef === a.ref),
          "Enter a unique reference using uppercase letters, digits or hyphens",
        );
      const { updated, changes } = proposal(x, a.ref);
      delta = changes
        .map((c) => c.field + " " + (c.from ?? "Missing") + " → " + c.to)
        .join(", ");
      rows = rows.map((r) => (r.id === a.id ? updated : r));
    }
    const before = list;
    list = snapshot(rows, ack, cycle);
    for (const id of [a.id, ...(a.kind === "Correct" ? x.siblings : [])]) {
      const previous = before.find((v) => v.r.id === id)!.state,
        next = list.find((v) => v.r.id === id)!.state;
      if (id !== a.id && previous === next) continue;
      events.push({
        id,
        at: a.at,
        previous,
        next,
        action: id === a.id ? a.kind : "Revalidated via " + a.id,
        reason: a.reason ?? "Review started",
        delta: id === a.id ? delta : "Reference now unique",
      });
    }
  }
  return { list, events };
}
export function explain(x: Case) {
  const flags = x.flags,
    summary =
      x.r.id +
      " · " +
      (flags.map((f) => labels[f.code]).join(", ") || "All checks pass");
  return {
    mode: "rule-based",
    summary,
    flags,
    suggestedActions: flags.map((f) => ({
      text: f.step,
      reason: labels[f.code],
      evidenceIds: f.evidencePaths,
    })),
    draftMessage:
      "Please review " + summary + ". " + flags.map((f) => f.step).join(" "),
    limitations:
      "Deterministic checks only. No model inference or external actions.",
  };
}
export type Hypothesis = Trade & { scenarioReadyAt: string | null };
export function simulate(
  cycle: number,
  cutoff = settings.cutoffLocal,
  source: Hypothesis[] = seed.records,
) {
  const rows = source.map(({ id, tradeDate, scenarioReadyAt: ready }) => {
    const due = deadline(tradeDate, cycle, cutoff);
    return {
      id,
      due,
      ready,
      result:
        ready === null
          ? "Unknown"
          : time(ready) <= time(due)
            ? "On time"
            : "Late",
    };
  });
  const lateRecordIds = rows
    .filter((r) => r.result === "Late")
    .map((r) => r.id);
  return {
    cycle,
    rows,
    deadline: rows[0]?.due,
    onTime: rows.filter((r) => r.result === "On time").length,
    late: lateRecordIds.length,
    unknown: rows.filter((r) => r.result === "Unknown").length,
    lateRecordIds,
  };
}
