import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";
import { isValidUsername, normalizeUsername } from "@/lib/profile/validation";
import { parseUsernameSegment } from "@/lib/friends/params";

async function userRedirect() {
  const rs = await nextConfig.redirects!();
  const r = rs.find((x) => x.source === "/groups/:id");
  expect(r).toBeDefined();
  const value = (r!.has as { value: string }[])[0].value;
  // Next якорить has.value як ^…$ і підтримує named groups
  return { r: r!, re: new RegExp(`^${value}$`) };
}

describe("redirect ?user= у next.config.ts", () => {
  it("destination і не-permanent", async () => {
    const { r } = await userRedirect();
    expect(r.destination).toBe("/u/:user/groups/:id");
    expect(r.permanent).toBe(false);
  });
  it("кожен валідний username за USERNAME_RE збігається з regex редиректу", async () => {
    const { re } = await userRedirect();
    for (const u of ["abc", "a_b", "a1_", "x".repeat(20), "123", "___"]) {
      expect(isValidUsername(u)).toBe(true);
      expect(re.test(u)).toBe(true);
    }
  });
  it("невалідні за USERNAME_RE (довжина, символи) не збігаються", async () => {
    const { re } = await userRedirect();
    for (const u of ["ab", "x".repeat(21), "", "a b", "a-b", "a.b", "а_б_в", "a/b", "a%20b", "../x", "ab\n"]) {
      expect(re.test(u)).toBe(false);
    }
  });
  it("великі літери: regex їх пропускає, але сторінка нормалізує до нижнього регістру (не 404)", async () => {
    const { re } = await userRedirect();
    expect(re.test("Ann")).toBe(true);
    expect(isValidUsername("Ann")).toBe(false);
    expect(parseUsernameSegment("Ann")).toBe(normalizeUsername("Ann"));
    expect(parseUsernameSegment("Ann")).toBe("ann");
  });
});
