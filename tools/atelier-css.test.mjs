import assert from "node:assert/strict";
import fs from "node:fs/promises";
import test from "node:test";
import { composeAtelierCss } from "./atelier-css.mjs";

const base = await fs.readFile(new URL("../runtime/dream-skin.css", import.meta.url), "utf8");
const theme = await fs.readFile(new URL("../runtime/atelier.css", import.meta.url), "utf8");

test("Atelier preserves native annotation margins and precedes appearance overrides", () => {
  const css = composeAtelierCss(base, theme);
  assert.ok(css.includes(theme));
  assert.ok(css.indexOf(theme) < css.indexOf('[data-dream-appearance~="message"]'));
  for (const id of ["claude-maid-atelier", "claude-maid-atelier-dark"]) {
    const exceptions = css.split("\n").filter(line => line.includes(":where(:not(") && line.includes(id));
    assert.equal(exceptions.length, 2);
  }
});

test("the build without Atelier keeps shared layout fixes and both annotation margins", () => {
  const css = composeAtelierCss(base, null);
  assert.doesNotMatch(css, /claude-maid-atelier|--claude-|__DREAM_(?:ANNOTATION_SCOPE|THEME_CSS)__/);
  assert.match(css, /\[data-response-annotation-target\] \{\s*margin-block: 4px 10px !important;/);
  assert.match(css, /\[data-response-annotation-target\] \{\s*margin: 0 !important;/);
  assert.ok(css.includes("--markdown-table-gutter: 0px !important;"));
});

test("a missing integration point or an empty theme fails the build", () => {
  assert.throws(() => composeAtelierCss(base.replace("__DREAM_THEME_CSS__", ""), theme), /theme slot/);
  assert.throws(() => composeAtelierCss(base.replace("__DREAM_ANNOTATION_SCOPE__", ""), theme), /spacing/);
  assert.throws(() => composeAtelierCss(base, ""), /empty/);
});
