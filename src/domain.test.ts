import { test, expect } from "vitest";
import golden from "../fixtures/expected.json";
import seed from "../fixtures/demo.json";
import {
  records,
  review,
  metrics,
  evaluate,
  priority,
  simulate,
  deadline,
  time,
  explain,
} from "./domain";
import { csv, restore, initial } from "./data";
const ack = {
  kind: "Acknowledge",
  id: "TRD-003",
  at: seed.settings.asOf,
} as const;
const fix = { ...ack, kind: "Correct", reason: "Verified" } as const;
test("golden evaluation and both cycles", () => {
  const { list } = review([]);
  expect(metrics(list)).toEqual(golden.baseline);
  const second = review([], 2).list;
  expect(
    list.flatMap((x, i) =>
      x.flags.length
        ? [
            {
              recordId: x.r.id,
              flags: x.flags.map((f) => f.code),
              severityT1: x.severity,
              severityT2: second[i].severity,
            },
          ]
        : [],
    ),
  ).toEqual(golden.cases);
  expect(explain(list[2]).suggestedActions[0].evidenceIds).toEqual([
    "ssiStatus",
  ]);
  expect(metrics([]).readinessPct).toBe(0);
  expect(list[2].r).not.toHaveProperty("scenarioReadyAt");
});
test("golden simulations including equality and unknown", () => {
  expect(simulate(1)).toMatchObject(golden.simulator.T1);
  expect(simulate(2)).toMatchObject(golden.simulator.T2);
  expect(simulate(1).rows[10].result).toBe("On time");
  expect(simulate(1, "15:59").late).toBe(4);
  expect(
    simulate(1, "16:00", [{ ...records[0], scenarioReadyAt: null }]),
  ).toMatchObject({ unknown: 1, onTime: 0, late: 0 });
});
test("independent flags, missing allocation and invalid rows", () => {
  const r = {
    ...records[5],
    ssiStatus: "missing",
    confirmationStatus: "pending",
    allocation: { quantity: 1, priceMinor: 0, currency: "GBP" },
  };
  expect(evaluate([r])[0].flags).toHaveLength(5);
  expect(evaluate([records[10]])[0].flags).toHaveLength(1);
  expect(() => evaluate([r, r])).toThrow();
  expect(() => evaluate([{ ...r, id: "" }])).toThrow();
  expect(() =>
    evaluate([
      JSON.parse(
        JSON.stringify({
          ...r,
          allocation: { ...r.allocation, currency: null },
        }),
      ),
    ]),
  ).toThrow();
});
test("calendar and offsets", () => {
  expect(
    deadline("2027-10-11", 1, "15:00", ["2027-10-11", "2027-10-13"]),
  ).toContain("13T15:00");
  for (const day of ["2027-10-15", "2027-10-10", "bad"])
    expect(() => deadline(day, 1)).toThrow();
  expect(() => deadline("2027-10-11", 1, "24:00")).toThrow();
  expect(() => time("2027-02-30T11:00:00Z")).toThrow();
  expect(() => time("2027-10-12T11:00:00")).toThrow();
  expect(evaluate(records, 1, "2027-10-12T15:00:00Z")[0].minutes).toBe(0);
});
test.each([
  [61, "High", "Medium"],
  [60, "Critical", "High"],
  [0, "Critical", "Critical"],
  [-1, "Critical", "Critical"],
] as const)("priority at %i", (n, a, b) => {
  expect(priority(["MISSING_SSI"], n)).toBe(a);
  expect(priority(["PRICE_MISMATCH"], n)).toBe(b);
  expect(priority([], n)).toBe("");
});
test("explicit verified change, immutable seed, reset", () => {
  expect(metrics(review([ack]).list)).toMatchObject({
    ...golden.baseline,
    acknowledged: 1,
  });
  expect(() => review([ack, ack])).toThrow();
  expect(() => review([{ ...fix, reason: " " }])).toThrow();
  const { events, list } = review([ack, fix]);
  expect(metrics(list)).toMatchObject(golden.afterValidSsiCorrectionTRD003);
  expect(events[1]).toMatchObject({
    previous: "Acknowledged",
    next: "Resolved",
    delta: "ssiStatus missing → valid",
  });
  expect(seed.records[2].ssiStatus).toBe("missing");
  expect(simulate(1)).toMatchObject(golden.simulator.T1);
  const reset = review(restore(null).actions);
  expect({
    ...metrics(reset.list),
    auditEvents: reset.events.length,
  }).toMatchObject(golden.afterReset);
});
test("duplicate repair", () => {
  const a = { ...fix, id: "TRD-007" };
  for (const ref of ["", "EXEC-007", "EXEC-002"])
    expect(() => review([{ ...a, ref }])).toThrow();
  const { events, list } = review([{ ...a, ref: "NEW-1" }]);
  expect(metrics(list).resolved).toBe(2);
  expect(events[1]).toMatchObject({ id: "TRD-008", next: "Resolved" });
});
test("storage validation", () => {
  for (const raw of [
    "bad",
    "{}",
    '{"version":2}',
    JSON.stringify({ ...initial, actions: [{ ...ack, id: "BAD" }] }),
  ])
    expect(() => restore(raw)).toThrow();
  expect(restore(JSON.stringify(initial))).toEqual(initial);
});
test("csv quoting and formula prefix", () => {
  expect(csv([["a,b", '"', "a\nb"]])).toBe('"a,b","""","a\nb"');
  for (const x of ["+", "-", "@", "=", "\t", " ="])
    expect(csv([[x]])).toBe("\"'" + x + '"');
});
