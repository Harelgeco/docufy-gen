import { test } from "node:test";
import { strictEqual } from "node:assert";
import { canUpgrade, planMailto } from "./plans";

test("the upgrade is offered only on the free plan", () => {
  strictEqual(canUpgrade({ status: "active", tier: "free" }), true);
  strictEqual(canUpgrade({ status: "active", tier: "pro" }), false);
  strictEqual(canUpgrade({ status: "active", tier: "enterprise" }), false);
  strictEqual(canUpgrade(undefined), false);
});

test("the payment email goes to support and names the plan", () => {
  for (const plan of ["כרטיסיית 50 מסמכים", "Pro חודשי", "Pro שנתי"]) {
    const url = new URL(planMailto(plan));
    strictEqual(url.pathname, "support@regadoc.com");
    strictEqual(url.searchParams.get("subject")?.includes(plan), true);
  }
});
