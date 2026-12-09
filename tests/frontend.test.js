import test from "node:test";
import assert from "node:assert/strict";
import {build} from "esbuild";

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
