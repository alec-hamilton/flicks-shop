import { supabaseDatabaseUrl } from "./config";

describe("the Supabase that load replaces", () => {
  it("should be a database on this machine, such as the local dev target", () => {
    const devTarget = "postgresql://postgres:postgres@127.0.0.1:54522/postgres";

    expect(supabaseDatabaseUrl({ SUPABASE_DATABASE_URL: devTarget })).toBe(devTarget);
    expect(
      supabaseDatabaseUrl({ SUPABASE_DATABASE_URL: "postgresql://postgres@localhost:54522/postgres" })
    ).toBe("postgresql://postgres@localhost:54522/postgres");
  });

  // Production was loaded once, at cutover, and from then holds the shop's only live data.
  it("should never be a database elsewhere, such as production", () => {
    expect(() =>
      supabaseDatabaseUrl({
        SUPABASE_DATABASE_URL:
          "postgresql://postgres.made-up-ref:made-up@aws-0-eu-west-2.pooler.supabase.com:5432/postgres",
      })
    ).toThrow(/names aws-0-eu-west-2\.pooler\.supabase\.com, which isn't on this machine/);
  });

  it("should be set", () => {
    expect(() => supabaseDatabaseUrl({})).toThrow(/SUPABASE_DATABASE_URL is not set/);
  });
});
