import test from "node:test";
import assert from "node:assert/strict";
import { lookup } from "../web/score.js";
import { readFileSync } from "node:fs";
const data = JSON.parse(readFileSync("web/model.json"));
test("every grid cell maps to its Python score", () => {
  let n = 0;
  for (let a = 0; a < 5; a++)
    for (let b = 0; b < 5; b++)
      for (let c = 0; c < 2; c++)
        for (let d = 0; d < 3; d++)
          for (let e = 0; e < 6; e++) {
            const point = lookup(data, [a, b, c, d, e]);
            assert.equal(point.score, data.scores[n++]);
            assert(point.score >= 0 && point.score <= 1);
          }
  assert.equal(n, 900);
  assert.equal(
    data.support.reduce((a, b) => a + b),
    128152,
  );
  assert.throws(() => lookup(data, [1, 1, 2, 0, 3]));
});
test("confusion matrix agrees with recall", () => {
  const { matrix, classes } = data.test;
  assert.equal(matrix[1][1] / classes[1].support, classes[1].recall);
});
