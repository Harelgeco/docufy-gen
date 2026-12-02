import { describe, test } from "node:test";
import { strictEqual } from "node:assert";
import { isDisposableEmail } from "./emailPolicy";

describe("isDisposableEmail", () => {
  test("blocks known throwaway providers regardless of case", () => {
    strictEqual(isDisposableEmail("x@Mailinator.com"), true);
    strictEqual(isDisposableEmail("a@yopmail.com"), true);
  });
  test("blocks subdomains of throwaway providers", () => {
    strictEqual(isDisposableEmail("a@inbox.guerrillamail.com"), true);
  });
  test("allows real personal and business addresses", () => {
    strictEqual(isDisposableEmail("dana@gmail.com"), false);
    strictEqual(isDisposableEmail("office@law-firm.co.il"), false);
  });
});
