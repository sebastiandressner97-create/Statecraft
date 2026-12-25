const el = (id) => document.getElementById(id);
let state = null,
  page = "Map",
  partner,
  metric = "gdp",
  blocked = false;
const money = (n) =>
  Math.abs(n) < 0.1 && n !== 0 ? (n < 0 ? "−" : "") + "$" + (Math.abs(n)*1000).toFixed(2) + "M" :
  (n < 0 ? "−" : "") +
  "$" +
  Math.abs(n).toLocaleString("en-US", { maximumFractionDigits: 2 }) +
  "B";
const pct = (n) => n.toFixed(1) + "%";
const dateText = (d) =>
  new Date(d).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
function save() {
  try {
    localStorage.setItem("statecraft", JSON.stringify(state));
    el("storage").textContent = "Saved on this browser";
  } catch {
    el("storage").textContent =
      "Save failed. Check browser storage before closing.";
  }
}
function commit() {
  save();
  render();
}
el("start").onclick = () => {
  const leader = el("leader").value.trim();
  if (!leader) return alert("Please enter your leader name.");
  if (blocked) return;
  state = migrate({
    leader,
    country: el("country").value,
    date: new Date().toISOString(),
    history: [],
  });
  commit();
};
el("reset").onclick = () => {
  if (confirm("Start a new game and erase this saved game?")) {
    localStorage.removeItem("statecraft");
    state = null;
    selected = null;
    partner = null;
    page = "Map";
    el("decision").value = "";
    el("storage").textContent = "";
    render();
  }
};
el("submit").onclick = () => {
  const text = el("decision").value.trim();
  if (!text) return;
  state.history.push("Instruction: " + text);
  state.report = "Instruction recorded in the journal.";
  el("decision").value = "";
  commit();
};
for (const [id, d, m] of [
  ["week", 7, 0],
  ["month", 0, 1],
  ["half", 0, 6],
]) {
  el(id).onclick = () => {
    if (
      m &&
      !confirm(
        "Long advances can skip city decisions. Unanswered issues reduce support. Continue?",
      )
    )
      return;
    selected = null;
    advance(state, d, m);
    if (page === "Map" && state.local.deadline) {
      mode = null;
      window.scrollTo(0, 0);
    }
    commit();
  };
}
document.querySelectorAll("nav button").forEach(
  (b) =>
    (b.onclick = () => {
      page = b.textContent;
      render();
    }),
);
const stats = (rows) =>
  '<div class="grid">' +
  rows
    .map(
      ([label, value]) =>
        "<article>" + label + "<strong>" + value + "</strong></article>",
    )
    .join("") +
  "</div>";
const bar = (label, n) =>
  '<div class="row">' +
  label +
  "<b>" +
  pct(n) +
  '</b></div><meter min="0" max="100" value="' +
  n +
  '"></meter>';
const controls = (label, i, step) =>
  [-step, step]
    .map(
      (n) =>
        `<button data-action="${i < 0 ? "Tax" : "Budget"}" data-index="${i}" data-change="${n}" aria-label="${label} ${n > 0 ? "plus" : "minus"} ${step}">${n > 0 ? "+" : ""}${n}</button>`,
    )
    .join("");
function chart(s) {
  const names = {
    gdp: "Real GDP · $B",
    approval: "Approval · %",
    inflation: "Inflation · %",
    debt: "Debt · $B",
    jobs: "Unemployment · %",
    poverty: "Poverty · %",
    pop: "Population · M",
  };
  const data = s.series.slice(-53),
    v = data.map((x) => x[metric]),
    lo = Math.min(...v),
    hi = Math.max(...v);
  const points = v.map((n, i) => [
    5 + (590 * i) / Math.max(1, v.length - 1),
    110 - (100 * (n - lo)) / (hi - lo || 1),
  ]);
  const [x, y] = points.at(-1);
  return `<section><div class="row"><h3>National trends</h3><select aria-label="Indicator" id="metric">${Object.entries(
    names,
  )
    .map(
      ([k, n]) =>
        '<option value="' +
        k +
        '" ' +
        (metric === k ? "selected" : "") +
        ">" +
        n +
        "</option>",
    )
    .join("")}</select></div>
 ${v.length === 1 ? "Advance one week to see your first change." : `<svg viewBox="0 0 600 120" role="img" aria-label="Weekly trend"><path d="M5 10H595 M5 60H595 M5 110H595" stroke="#37475b"/><polyline points="${points.join(" ")}" fill="none" stroke="#66dbbe" stroke-width="3"/><circle cx="${x}" cy="${y}" r="5" fill="#66dbbe"/></svg>`}
 <div class="row"><small>${dateText(data[0].date)} · ${v[0].toFixed(2)}</small><small>Latest · ${v.at(-1).toFixed(2)}</small></div></section>`;
}
function render() {
  const s = state;
  el("setup").hidden = !!s;
  el("game").hidden = !s;
  layout(s);
  if (!s) return;
  el("nation").textContent = s.country;
  el("president").textContent = "Leader · " + s.leader;
  el("date").textContent = dateText(s.date) + " · Week " + (s.week + 1);
  el("report").textContent = s.report;
  el("actions").textContent =
    2 - s.used.length + " actions left · renew in " + (7 - s.days) + " days";
  document
    .querySelectorAll("nav button")
    .forEach((b) => b.classList.toggle("active", page === b.textContent));
  const view = el("view"),
    f = fiscal(s);
  if (page === "Map") cityPanel(s);
  if (page === "Overview")
    view.innerHTML =
      stats([
        ["Real GDP", money(s.gdp)],
        ["Annualized growth", pct(s.growth)],
        ["Approval", pct(s.approval)],
        ["Stability", pct(s.stability)],
        ["Inflation", pct(s.inflation)],
        ["Unemployment", pct(s.jobs)],
        ["National debt", money(s.debt)],
        ["Annual balance", money(f.balance)],
      ]) +
      chart(s) +
      "<h3>Population & wellbeing</h3>" +
      stats([
        ["Population", s.pop.toFixed(2) + "M"],
        ["Poverty", pct(s.poverty)],
        ["Happiness", pct(s.happiness)],
        ["Living standards", pct(s.living)],
        ["Treasury", money(s.cash)],
        ["Foreign reserves", money(s.reserves)],
        ["Military readiness", pct(s.quality[3])],
        ["Debt / GDP", pct((100 * s.debt) / s.gdp)],
      ]) +
      "<p>Scenario estimates in constant US dollars. B = billion, M = million.</p>";
  if (page === "Budget")
    view.innerHTML =
      stats([
        ["Annual revenue", money(f.revenue)],
        ["Expenditure", money(f.spending)],
        ["Interest included", money(f.interest)],
        ["Annual balance", money(f.balance)],
      ]) +
      `<section><div class="row"><b>Effective tax · ${s.tax}%</b><div>${controls("Tax", -1, 1)}</div></div><p>Higher taxes reduce approval and demand. Deficits draw on cash before borrowing.</p></section>
 <section><h3>Ministry funding</h3><p>Adjust funding relative to baseline. Bars show current quality. Each portfolio can change once per week.</p>${ministries.map((m, i) => `<div class="row"><b>${m} · ${s.budget[i]}%</b><div>${controls(m, i, 10)}</div></div>${bar("Quality", s.quality[i])}`).join("")}</section>`;
  if (page === "Politics")
    view.innerHTML =
      stats([
        ["Approval", pct(s.approval)],
        ["Stability", pct(s.stability)],
        ["Next election", 208 - (s.week % 208) + " weeks"],
        ["Last winner", s.mandate],
      ]) +
      "<section><h3>Voting intentions</h3>" +
      polls(s)
        .map((n, i) =>
          bar(["Government", "Labour Alliance", "Civic Party"][i], n),
        )
        .join("") +
      "<p>All scenarios use a four-year election. The opposition forms a coalition below 50% government support. You continue as the new cabinet with baseline taxes and funding. Final turnout can shift support by six points.</p></section>";
  if (page === "World") {
    const countries = Object.keys(profiles).filter((c) => c !== s.country);
    partner = partner || countries[0];
    const p = s.partners[partner];
    view.innerHTML =
      stats([
        ["Tension", pct(s.tension)],
        ["Conflict", s.war ? s.war + " weeks" : "Peace"],
        [
          "Trade agreements",
          Object.values(s.partners).filter((x) => x.status === "Trading")
            .length,
        ],
        [
          "Sanctions",
          Object.values(s.partners).filter((x) => x.status === "Sanctioned")
            .length,
        ],
      ]) +
      `<section><h3>Foreign affairs</h3><select id="partner" aria-label="Partner">${countries.map((c) => "<option " + (c === partner ? "selected" : "") + ">" + c + "</option>").join("")}</select>${bar(p.status + " · Relations", p.relations)}
 ${["Summit", "Trade pact", "Sanctions", "Normalize"].map((a) => '<button data-action="' + a + '">' + a + "</button>").join("")}
 <p>One diplomatic action per week. Summits cost 0.05% of GDP and ease tensions. Trade requires 60 relations and boosts growth. Sanctions hurt trade and raise conflict risk above 50 tension. Normalize ends a pact or sanctions.</p></section>`;
  }
  if (page === "Journal") {
    view.replaceChildren();
    for (const [title, items] of [
      [
        "National events",
        s.events.map((e) => dateText(e.date) + " · " + e.message),
      ],
      ["Decision History", s.history],
    ]) {
      const box = document.createElement("section"),
        heading = document.createElement("h3");
      heading.textContent = title;
      box.append(heading);
      for (const line of items.length
        ? items.slice().reverse()
        : ["No entries yet."]) {
        const p = document.createElement("p");
        p.textContent = line;
        box.append(p);
      }
      view.append(box);
    }
  }
  if (el("metric"))
    el("metric").onchange = (e) => {
      metric = e.target.value;
      render();
    };
  if (el("partner"))
    el("partner").onchange = (e) => {
      partner = e.target.value;
      focusPartner = true;
      render();
    };
  view.querySelectorAll("[data-action]").forEach(
    (b) =>
      (b.onclick = () => {
        const d = b.dataset,
          error = decide(
            s,
            d.action,
            d.index === undefined ? partner : +d.index,
            +d.change,
          );
        if (error) el("report").textContent = error;
        else commit();
      }),
  );
}
el("check").onclick = async () => {
  try {
    const response = await fetch(
      "https://proud-band-410a.sebastiandressner97.workers.dev/",
    );
    el("serverStatus").textContent =
      response.ok && (await response.json()).status === "Backend online"
        ? "Server Online"
        : "Server Offline";
  } catch {
    el("serverStatus").textContent = "Server Offline";
  }
};
try {
  const raw = localStorage.getItem("statecraft");
  if (raw) {
    const old = JSON.parse(raw);
    if (
      !Object.hasOwn(profiles, old.country) ||
      !Array.isArray(old.history) ||
      !Number.isFinite(Date.parse(old.date)) ||
      (old.version && old.version !== 1)
    )
      throw Error();
    if (!old.version) localStorage.setItem("statecraft.legacy", raw);
    state = migrate(old);
    render();
    if (!old.version) save();
  }
} catch {
  blocked = true;
  state = null;
  selected = null;
  el("start").disabled = true;
  el("storage").textContent =
    "Cannot read this browser save. Original storage left untouched.";
}
render();
