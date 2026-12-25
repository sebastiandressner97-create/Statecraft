let selected = null,
  focusPartner = false,
  world = false,
  zoom = 1,
  camera,
  mode,
  drag,
  paths = {};
const coords = ([name, x, y]) => [
  x * 100,
  (-Math.asinh(Math.tan((y * Math.PI) / 180)) * 18000) / Math.PI,
];
function buildAtlas() {
  const ids = Object.fromEntries(
    Object.entries(places).map(([name, [id]]) => [id, name]),
  );
  for (const [id, d] of Object.entries(land)) {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    const name = ids[id];
    if (name) {
      paths[name] = path;
      path.classList.add("playable");
      path.onclick = () => {
        if (moved) return;
        if (!state) {
          el("country").value = name;
          world = false;
          mode = null;
          render();
        } else if (name === state.country) {
          page = "Map";
          mode = null;
          render();
        } else {
          partner = name;
          page = "World";
          focusPartner = true;
          render();
        }
      };
    }
    el("earth").append(path);
  }
  el("country").onchange = () => {
    world = false;
    mode = null;
    render();
  };
  el("home").onclick = () => {
    world = false;
    mode = null;
    render();
  };
  el("globe").onclick = () => {
    if (state) {
      page = "World";
      focusPartner = false;
    }
    world = true;
    mode = null;
    render();
  };
  for (const [id, m] of [
    ["plus", 1.5],
    ["minus", 1 / 1.5],
  ])
    el(id).onclick = () => {
      zoom = clamp(zoom * m, 0.5, 60);
      paint();
    };
  const svg = el("earth");
  svg.onpointerdown = (e) => {
    moved = false;
    drag = [e.clientX, e.clientY, ...camera];
  };
  svg.onpointermove = (e) => {
    if (!drag) return;
    const dx = e.clientX - drag[0],
      dy = e.clientY - drag[1];
    if (!moved && Math.hypot(dx, dy) < 6) return;
    moved = true;
    svg.setPointerCapture(e.pointerId);
    camera[0] = clamp(drag[2] - dx * scale, -18000, 18000);
    camera[1] = clamp(drag[3] - dy * scale, -14000, 9000);
    paint();
  };
  svg.onpointerup = svg.onpointercancel = () => (drag = null);
  new ResizeObserver(() => {
    if (camera) paint();
  }).observe(el("atlas"));
}
let moved = false,
  scale;
function layout(s) {
  document.querySelector("nav").hidden = !s;
  const on = !s || page === "Map" || page === "World";
  el("atlas").hidden = !on;
  document.querySelector("main").classList.toggle("mapped", on);
  el("notes").hidden = el("reset").hidden = page !== "Journal";
  if (!on) {
    mode = null;
    return;
  }
  if (!Object.keys(paths).length) buildAtlas();
  const name = s ? s.country : el("country").value;
  if (s) {
    const a = districts(s);
    selected ??= a.index;
    world = page === "World";
    partner ||= Object.keys(s.partners)[0];
  } else {
    const [g, p, , inf, u] = profiles[name];
    el("preview").innerHTML =
      `<b>${money(g)} GDP · ${p}M people</b><br>Inflation ${inf}% · Unemployment ${u}%<br><small>Illustrative starting figures</small>`;
  }
  const target = world && s && focusPartner ? partner : name;
  const next = [!!s, name, world, target].join();
  if (mode !== next) {
    mode = next;
    zoom = 1;
    const points = places[target].slice(1).map(coords);
    const ranges = [0, 1].map((i) => points.map((p) => p[i]));
    const [x, y] = ranges.map((r) => (Math.min(...r) + Math.max(...r)) / 2);
    const [dx, dy] = ranges.map((r) => Math.max(...r) - Math.min(...r));
    camera =
      world && (!s || !focusPartner)
        ? [0, -3000, 37500, 19700]
        : [x, y, Math.max(780, dx * 1.6), Math.max(720, dy * 1.92)];
  }
  for (const [country, path] of Object.entries(paths)) {
    const status = s?.partners[country]?.status;
    path.setAttribute(
      "class",
      "playable " +
        (country === name
          ? "own"
          : world && s && country === partner
            ? "foreign"
            : status || ""),
    );
  }
  el("globe").textContent = world ? "Fit world" : "World map";
  el("key").textContent = !s
    ? "15 playable nations  ·  Drag to explore"
    : world
      ? "Gold   Home     /     Blue   Selected     /     Mint   Trade"
      : "●  City     /     ◆  Decision     /     ◷  Construction";
  paint();
}
function paint() {
  const box = el("atlas"),
    w = box.clientWidth,
    h = box.clientHeight;
  if (!w || !camera) return;
  const [x, y, dx, dy] = camera;
  scale = Math.max(dx / w, dy / h) / zoom;
  el("earth").setAttribute(
    "viewBox",
    [x - (w * scale) / 2, y - (h * scale) / 2, w * scale, h * scale].join(" "),
  );
  const name = state ? state.country : el("country").value;
  const pins = el("pins");
  pins.replaceChildren();
  pins.classList.toggle("global", world);
  const local = state?.local;
  const items = world
    ? Object.keys(places).map((c) => [c, ...places[c][1].slice(1)])
    : places[name].slice(1);
  items.forEach((item, i) => {
    const [a, b] = coords(item),
      left = w / 2 + (a - x) / scale,
      top = h / 2 + (b - y) / scale;
    const active = world
      ? item[0] === name || (state && item[0] === partner)
      : i === selected;
    const urgent = !world && local?.deadline && i === local.index;
    const working = !world && local?.cities[i].work;
    const pin = document.createElement("button");
    pin.className =
      "pin" + (active ? " picked" : "") + (urgent ? " urgent" : "");
    pin.style.left = left + "px";
    pin.style.top = top + "px";
    pin.setAttribute("aria-label", item[0]);
    pin.innerHTML = `<i>${urgent ? "◆" : working ? "◷" : "●"}</i>${!world || active || zoom > 4 ? "<span>" + item[0] + "</span>" : ""}`;
    pin.onclick = () => {
      if (world) {
        moved = false;
        paths[item[0]].onclick();
      } else if (state) {
        selected = i;
        render();
        if (innerWidth <= 850) el("view").scrollIntoView({ block: "start" });
      } else {
        el("leader").focus();
      }
    };
    pins.append(pin);
  });
}
function cityPanel(s) {
  const a = s.local,
    c = a.cities[selected],
    issue = cases[a.issue],
    due = a.deadline && a.index === selected;
  const disabled = s.used.length >= 2 ? "disabled" : "";
  el("view").innerHTML =
    `<div class="hud"><div>Approval<b>${pct(s.approval)}</b></div><div>Treasury<b>${money(s.cash)}</b></div><div>Inflation<b>${pct(s.inflation)}</b></div></div>
 <div class="city"><select id="city" aria-label="City">${a.cities.map((t, i) => `<option value="${i}" ${selected === i ? "selected" : ""}>${t.name} · ${Math.round(t.trust)}% support</option>`).join("")}</select>
 ${
   due
     ? `<small class="deadline">DECISION DUE IN ${a.deadline - s.week} WEEK${a.deadline - s.week === 1 ? "" : "S"}</small>
 <h3>${issue[0]}</h3><p>${issue[1]}</p>
 <button id="relief" ${disabled}>${issue[2]}<small>${money(price(s, false))} · +6 local support now</small></button>
 <button id="build" ${disabled}>${issue[3]}<small>${money(price(s, true))} · 6 weeks · +10 support<br>+2 ${ministries[issue[4]]} quality</small></button>
 <small>Inaction costs support and growth. Shortfalls add to debt.</small>`
     : `<h3>${c.work ? cases[c.work.issue][3] : "Local outlook"}</h3>
 <p>${c.work ? "In progress · " + (c.work.due - s.week) + " weeks left." : c.projects + " projects completed. No urgent requests."}</p>
 ${a.deadline ? `<button id="urgent">◆ Review ${a.cities[a.index].name}</button>` : "Next city briefing in " + (a.next - s.week) + " weeks."}`
 }
 </div><small>Election in ${208 - (s.week % 208)} weeks · Cities carry 20% of the vote<br>${a.united ? "✓ National investment goal met" : "Build in every city for +5 stability · " + a.cities.filter((c) => c.projects).length + "/3"}</small>`;
  if (due)
    for (const id of ["relief", "build"])
      el(id).onclick = () => {
        if (respond(s, id === "build")) commit();
      };
  if (el("urgent"))
    el("urgent").onclick = () => {
      selected = a.index;
      render();
    };
  el("city").onchange = (e) => {
    selected = Number(e.target.value);
    render();
  };
}
