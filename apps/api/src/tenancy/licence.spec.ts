import { effectiveLicence, licenceBlocked, type LicenceSource } from "./licence";

const plan = {
  id: "plan-1",
  name: "Growth",
  maxInstitutes: 5,
  maxStaffPerInstitute: 15,
  maxStudentsPerInstitute: 500,
  maxMessagesPerMonth: 1000,
  modules: ["community", "practice"],
};

const base: LicenceSource = {
  status: "ACTIVE",
  licenceStartsAt: new Date("2026-04-01T00:00:00Z"),
  licenceEndsAt: new Date("2027-03-31T00:00:00Z"),
  maxInstitutes: null,
  maxStaffPerInstitute: null,
  maxStudentsPerInstitute: null,
  maxMessagesPerMonth: null,
  extraModules: [],
  plan,
};

const now = new Date("2026-11-28T10:00:00Z");

describe("effectiveLicence", () => {
  it("takes the plan's limits and modules", () => {
    const lic = effectiveLicence(base, now);
    expect(lic.block).toBeNull();
    expect(lic.planName).toBe("Growth");
    expect(lic.limits).toEqual({
      institutes: 5,
      staffPerInstitute: 15,
      studentsPerInstitute: 500,
      messagesPerMonth: 1000,
    });
    // Catalogue order, not the stored order.
    expect(lic.modules).toEqual(["practice", "community"]);
  });

  it("lets the client's own limits override the plan, including zero", () => {
    const lic = effectiveLicence(
      { ...base, maxInstitutes: 8, maxStaffPerInstitute: 0, maxMessagesPerMonth: 0 },
      now,
    );
    expect(lic.limits).toEqual({
      institutes: 8,
      staffPerInstitute: 0,
      studentsPerInstitute: 500,
      messagesPerMonth: 0,
    });
  });

  it("adds add-on modules and ignores unknown keys", () => {
    const lic = effectiveLicence({ ...base, extraModules: ["commerce", "teleport"] }, now);
    expect(lic.modules).toEqual(["practice", "community", "commerce"]);
  });

  it("has no limits and no modules without a plan", () => {
    const lic = effectiveLicence({ ...base, plan: null }, now);
    expect(lic.limits).toEqual({
      institutes: null,
      staffPerInstitute: null,
      studentsPerInstitute: null,
      messagesPerMonth: null,
    });
    expect(lic.modules).toEqual([]);
  });

  it("blocks a suspended, expired or not-yet-started licence", () => {
    expect(effectiveLicence({ ...base, status: "SUSPENDED" }, now).block).toBe("SUSPENDED");
    expect(effectiveLicence(base, new Date("2027-04-01T00:00:00Z")).block).toBe("EXPIRED");
    expect(effectiveLicence(base, new Date("2026-03-01T00:00:00Z")).block).toBe("NOT_STARTED");
    expect(
      effectiveLicence({ ...base, licenceEndsAt: null }, new Date("2030-01-01")).block,
    ).toBeNull();
  });

  it("explains a block with a code the apps recognise", () => {
    const res = licenceBlocked(
      effectiveLicence(base, new Date("2027-04-01T00:00:00Z")),
    ).getResponse() as { error: string; message: string };
    expect(res.error).toBe("LICENCE_EXPIRED");
    expect(res.message).toContain("31 Mar 2027");
  });
});
