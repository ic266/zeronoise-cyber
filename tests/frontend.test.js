import test from "node:test";
import assert from "node:assert/strict";
import {build} from "esbuild";
import {excerptText} from "../frontend/excerpts.js";

test("source excerpts display punctuation and remove escaped feed markup", () => {
  assert.equal(excerptText("Microsoft &#8216;NemesIIS&#8217;"), "Microsoft ‘NemesIIS’");
  assert.equal(excerptText("&lt;p&gt;Apps &amp;quot;A&amp;quot; &amp;amp; B&lt;/p&gt;"), 'Apps "A" & B');
  assert.equal(excerptText("Versions &lt; 2.0"), "Versions < 2.0");
  assert.equal(excerptText(undefined), "");
});

test("dashboard can start without requesting a second JavaScript asset", async () => {
  const {metafile} = await build({
    entryPoints: ["frontend/app.js"],
    bundle: true,
    format: "esm",
    outfile: "public/app.js",
    metafile: true,
    write: false,
  });

  const entry = metafile.outputs["public/app.js"];
  assert.deepEqual(entry.imports, []);
  assert.ok(entry.inputs["frontend/topics.js"].bytesInOutput > 0);
});
