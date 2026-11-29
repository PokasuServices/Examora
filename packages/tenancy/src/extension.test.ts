import { describe, expect, it } from "vitest";
import { TenantAccessError, TenantContextMissingError, type TenantContext } from "./context";
import { applyTenancy, buildTenancyMap, type ModelMeta } from "./extension";

const s = (name: string) => ({ name, kind: "scalar", type: "String", isList: false });
const o = (name: string, type: string, isList = false) => ({ name, kind: "object", type, isList });

const MODELS: ModelMeta[] = [
  { name: "Role", fields: [s("id"), s("name")] },
  { name: "Institute", fields: [s("id"), s("clientId")] },
  { name: "Quiz", fields: [s("id"), s("clientId"), s("slug"), o("sections", "QuizSection", true)] },
  {
    name: "QuizSection",
    fields: [s("id"), s("clientId"), o("quiz", "Quiz"), o("items", "Item", true)],
  },
  { name: "Item", fields: [s("id"), s("clientId"), s("data")] },
  { name: "Cohort", fields: [s("id"), s("clientId"), s("instituteId")] },
  { name: "User", fields: [s("id"), s("clientId"), s("instituteId"), s("email")] },
  { name: "Session", fields: [s("id"), s("clientId"), o("cohort", "Cohort")] },
  { name: "Mark", fields: [s("id"), s("clientId"), o("session", "Session")] },
  {
    name: "Notification",
    fields: [s("id"), { ...s("clientId"), isRequired: false }, s("title")],
  },
];
const map = buildTenancyMap(MODELS, {
  exclude: ["Institute"],
  instituteScoped: ["Cohort"],
  instituteShared: ["User"],
  instituteVia: { Session: ["cohort"], Mark: ["session", "cohort"] },
});
const A: TenantContext = { kind: "tenant", clientId: "A", instituteId: null };
const A1: TenantContext = { kind: "tenant", clientId: "A", instituteId: "inst-1" };

describe("buildTenancyMap", () => {
  it("treats every model with clientId as a tenant table, minus exclusions", () => {
    expect([...map.tenant].sort()).toEqual([
      "Cohort",
      "Item",
      "Mark",
      "Notification",
      "Quiz",
      "QuizSection",
      "Session",
      "User",
    ]);
    expect([...map.platform]).toEqual(["Notification"]);
  });
});

describe("applyTenancy", () => {
  it("leaves global tables alone", () => {
    const args = { where: { name: "MENTOR" } };
    expect(applyTenancy(map, "Role", "findMany", args, null)).toBe(args);
  });

  it("fails closed without a context", () => {
    expect(() => applyTenancy(map, "Quiz", "findMany", {}, null)).toThrow(
      TenantContextMissingError,
    );
  });

  it("blocks the platform owner from client data", () => {
    expect(() => applyTenancy(map, "Quiz", "findMany", {}, { kind: "platform" })).toThrow(
      TenantAccessError,
    );
  });

  it("gives the platform owner only null-client rows in nullable tables", () => {
    const P: TenantContext = { kind: "platform" };
    expect(applyTenancy(map, "Notification", "findMany", {}, P)?.where).toEqual({
      clientId: null,
    });
    expect(applyTenancy(map, "Notification", "create", { data: { title: "x" } }, P)?.data).toEqual({
      title: "x",
      clientId: null,
    });
    expect(() => applyTenancy(map, "Cohort", "findMany", {}, P)).toThrow(TenantAccessError);
  });

  it("does nothing in system mode", () => {
    const args = { where: { id: "q" } };
    expect(applyTenancy(map, "Quiz", "findUnique", args, { kind: "system" })).toBe(args);
  });

  it("filters reads, keeping unique keys at the top level", () => {
    expect(applyTenancy(map, "Quiz", "findUnique", { where: { id: "q" } }, A)).toEqual({
      where: { id: "q", clientId: "A" },
    });
    expect(applyTenancy(map, "Quiz", "count", undefined, A)).toEqual({
      where: { clientId: "A" },
    });
  });

  it("overrides a client id the caller tried to pass", () => {
    const out = applyTenancy(map, "Quiz", "findMany", { where: { clientId: "B" } }, A);
    expect(out?.where).toEqual({ clientId: "A" });
  });

  it("adds the institute only on institute-scoped tables", () => {
    expect(applyTenancy(map, "Cohort", "findMany", {}, A1)?.where).toEqual({
      clientId: "A",
      instituteId: "inst-1",
    });
    expect(applyTenancy(map, "Quiz", "findMany", {}, A1)?.where).toEqual({ clientId: "A" });
    expect(applyTenancy(map, "Cohort", "findMany", {}, A)?.where).toEqual({ clientId: "A" });
  });

  it("limits shared tables to the institute plus rows with no institute", () => {
    const shared = { OR: [{ instituteId: "inst-1" }, { instituteId: null }] };
    expect(applyTenancy(map, "User", "findMany", { where: { email: "x" } }, A1)?.where).toEqual({
      email: "x",
      clientId: "A",
      AND: [shared],
    });
    // A unique key stays at the top level; existing AND filters are kept.
    expect(
      applyTenancy(map, "User", "findUnique", { where: { id: "u1", AND: { email: "x" } } }, A1)
        ?.where,
    ).toEqual({ id: "u1", clientId: "A", AND: [{ email: "x" }, shared] });
    // Not bound to an institute: the whole client.
    expect(applyTenancy(map, "User", "findMany", {}, A)?.where).toEqual({ clientId: "A" });
  });

  it("limits tables that belong to an institute through a relation", () => {
    expect(applyTenancy(map, "Mark", "findMany", { where: { id: "m" } }, A1)?.where).toEqual({
      id: "m",
      clientId: "A",
      AND: [{ session: { cohort: { instituteId: "inst-1" } } }],
    });
    expect(applyTenancy(map, "Session", "count", {}, A)?.where).toEqual({ clientId: "A" });
  });

  it("refuses a relation path that doesn't end at an institute-scoped table", () => {
    expect(() => buildTenancyMap(MODELS, { instituteVia: { Mark: ["session"] } })).toThrow(
      /not institute-scoped/,
    );
  });

  it("tags creates and nested creates, without mutating the input", () => {
    const data = {
      slug: "x",
      clientId: "B",
      sections: {
        create: [{ items: { createMany: { data: [{ data: "1" }] } } }],
      },
    };
    const out = applyTenancy(map, "Quiz", "create", { data }, A);
    expect(out?.data).toEqual({
      slug: "x",
      clientId: "A",
      sections: {
        create: [
          {
            clientId: "A",
            items: { createMany: { data: [{ data: "1", clientId: "A" }] } },
          },
        ],
      },
    });
    expect(data.clientId).toBe("B");
  });

  it("tags createMany rows", () => {
    const out = applyTenancy(map, "Item", "createMany", { data: [{}, {}] }, A);
    expect(out?.data).toEqual([{ clientId: "A" }, { clientId: "A" }]);
  });

  it("handles upsert and nested writes inside updates", () => {
    const out = applyTenancy(
      map,
      "Quiz",
      "upsert",
      {
        where: { id: "q" },
        create: { slug: "x" },
        update: {
          clientId: "B",
          sections: {
            update: [{ where: { id: "s" }, data: { items: { create: { data: "y" } } } }],
            connectOrCreate: { where: { id: "s2" }, create: {} },
          },
        },
      },
      A,
    );
    expect(out).toEqual({
      where: { id: "q", clientId: "A" },
      create: { slug: "x", clientId: "A" },
      update: {
        sections: {
          update: [
            {
              where: { id: "s" },
              data: { items: { create: { data: "y", clientId: "A" } } },
            },
          ],
          connectOrCreate: { where: { id: "s2" }, create: { clientId: "A" } },
        },
      },
    });
  });

  it("never lets an update change the client", () => {
    const out = applyTenancy(
      map,
      "Quiz",
      "updateMany",
      { where: {}, data: { clientId: "B", slug: "z" } },
      A,
    );
    expect(out).toEqual({ where: { clientId: "A" }, data: { slug: "z" } });
  });
});
