import { describe, test } from "node:test";
import { strictEqual } from "node:assert";
import { isPreviewHost } from "./previewHost";

describe("isPreviewHost", () => {
  test("treats preview and local addresses as preview", () => {
    strictEqual(isPreviewHost("localhost"), true);
    strictEqual(isPreviewHost("id-preview--d8d99740-20d3-494b-bf5d-549f4a68eb1c.lovable.app"), true);
    strictEqual(isPreviewHost("id-preview-6--d8d99740-20d3-494b-bf5d-549f4a68eb1c.lovable.app"), true);
    strictEqual(isPreviewHost("preview--docufy-gen.lovable.app"), true);
  });

  test("treats the published site and custom domains as public", () => {
    strictEqual(isPreviewHost("docufy-gen.lovable.app"), false);
    strictEqual(isPreviewHost("regadoc.com"), false);
    strictEqual(isPreviewHost("www.regadoc.com"), false);
    strictEqual(isPreviewHost("project--d8d99740-20d3-494b-bf5d-549f4a68eb1c.lovable.app"), false);
    strictEqual(isPreviewHost("id-preview--x.example.com"), false);
  });
});
