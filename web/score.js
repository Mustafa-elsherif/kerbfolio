export function lookup(data, values) {
  const axes = Object.values(data.axes);
  if (values.length !== axes.length)
    throw new RangeError("Incomplete conditions");
  const n = values.reduce((index, x, i) => {
    const size = axes[i].length;
    if (!Number.isInteger(x) || x < 0 || x >= size)
      throw new RangeError("Invalid category");
    return index * size + x;
  }, 0);
  return { score: data.scores[n], support: data.support[n] };
}
