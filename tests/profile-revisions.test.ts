import { describe, expect, it } from "vitest";
import { emptyConstraint, emptyProfile, withProfileRevision } from "@/lib/nutrition/profiles";

describe("profile revision retention", () => {
  it("increments version and preserves previous scientific constraints", () => {
    const first = emptyProfile("profile-v");
    first.name = "Starter";
    first.phase = "starter";
    first.constraints = [{ ...emptyConstraint("crude_protein", 0), min: 200 }];
    const second = withProfileRevision(undefined, first);
    const edited = { ...second, constraints: [{ ...emptyConstraint("crude_protein", 0), min: 210 }] };
    const third = withProfileRevision(second, edited);
    expect(third.version).toBe(2);
    expect(third.constraints[0].min).toBe(210);
    expect(third.revisions).toHaveLength(1);
    expect(third.revisions?.[0].version).toBe(1);
    expect(third.revisions?.[0].constraints[0].min).toBe(200);
    expect(first.constraints[0].min).toBe(200);
  });

  it("caps retained revisions", () => {
    let profile = emptyProfile("profile-cap");
    profile.name = "Cap";
    profile.phase = "starter";
    profile.constraints = [{ ...emptyConstraint("crude_protein", 0), min: 200 }];
    profile = withProfileRevision(undefined, profile);
    for (let index = 0; index < 5; index += 1) {
      profile = withProfileRevision(profile, { ...profile, notes: String(index) }, 3);
    }
    expect(profile.revisions).toHaveLength(3);
    expect(profile.version).toBe(6);
  });
});
