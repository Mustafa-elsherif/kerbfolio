import { lookup } from "./score.js";
const el = (id) => document.getElementById(id),
  pct = (n) => (n * 100).toFixed(1) + "%",
  fmt = (n) => n.toLocaleString("en-GB");
function mount(data) {
  const form = el("filters");
  const defaults = [0, 2, 0, 0, 1];
  Object.entries(data.axes).forEach(([name, items], i) => {
    const label = document.createElement("label");
    label.textContent = name;
    const select = document.createElement("select");
    select.id = "f" + i;
    items.forEach((s, j) =>
      select.add(
        new Option(
          s + (i === 4 ? " mph" : ""),
          j,
          j === defaults[i],
          j === defaults[i],
        ),
      ),
    );
    label.append(select);
    form.append(label);
  });
  function render() {
    const values = Array.from(form.elements, (e) => Number(e.value));
    const { score, support } = lookup(data, values);
    el("score").textContent = pct(score);
    el("support").textContent =
      fmt(support) + " matching casualties in the 2023 training set.";
    el("warning").textContent =
      (support < 50
        ? "Sparse evidence. Treat this estimate with extra caution. "
        : "") + "At a 27% cutoff the model missed 59.5% of KSI cases in 2025.";
    el("profile").replaceChildren();
    data.axes["Speed limit"].forEach((limit, i) => {
      const point = lookup(data, [...values.slice(0, 4), i]);
      const row = document.createElement("button");
      row.type = "button";
      row.setAttribute("aria-pressed", String(i === values[4]));
      row.innerHTML =
        "<span>" +
        Number(limit) +
        ' mph</span><span class="bar"><i style="width:' +
        pct(point.score) +
        '"></i></span><b>' +
        pct(point.score) +
        "</b>";
      if (point.support < 50) row.querySelector("b").append(" †");
      row.onclick = () => {
        form.elements[4].value = i;
        render();
        el("profile").children[i].focus({ preventScroll: true });
      };
      el("profile").append(row);
    });
  }
  form.onchange = render;
  el("reset").onclick = () => {
    form.reset();
    render();
  };
  render();
  el("years").innerHTML = data.years
    .map(
      ({ n, ksi, excluded }, i) =>
        "<div><b>" +
        (2023 + i) +
        " / " +
        ["Fit", "Validation", "Test"][i] +
        "</b><strong>" +
        pct(ksi / n) +
        "</strong>" +
        fmt(ksi) +
        " KSI in " +
        fmt(n) +
        "<br>" +
        fmt(excluded) +
        " excluded</div>",
    )
    .join("");
  const m = data.test;
  el("metrics").innerHTML =
    "<p>Histogram boosting · 2023 training · 2024 threshold selection · 2025 held out. Macro F1 " +
    m.macro.toFixed(3) +
    " · ROC AUC " +
    m.auc.toFixed(3) +
    " · Brier " +
    m.brier.toFixed(3) +
    "</p><table><caption>Recorded versus predicted injuries</caption><tr><th>Observed</th><th>Slight</th><th>KSI</th></tr>" +
    m.matrix
      .map(
        ([a, b], i) =>
          "<tr><th>" +
          ["Slight", "KSI"][i] +
          "</th><td>" +
          fmt(a) +
          "</td><td>" +
          fmt(b) +
          "</td></tr>",
      )
      .join("") +
    "</table><p>Road user was the strongest signal. Permuting it reduced test ROC AUC by " +
    data.importance["Road user"].toFixed(3) +
    ". This does not identify causes.</p>";
  el("status").hidden = true;
  el("sheet").hidden = false;
  el("sheet").dataset.ready = "";
}
fetch("model.json")
  .then((r) => {
    if (!r.ok) throw Error();
    return r.json();
  })
  .then(mount)
  .catch(() => {
    el("status").innerHTML =
      'Model unavailable. <button id="retry">Reload study</button>';
    el("retry").onclick = () => location.reload();
  });
