// Scenario estimates, not live statistics. USD billions, millions, then percentages.
// GDP, people, debt/GDP, inflation, unemployment, poverty, effective tax, service quality, annual population growth.
const profiles = {
  "United Kingdom": [3600, 69, 101, 3, 4.6, 14, 37, 76, 0.5],
  "United States": [30000, 341, 122, 3, 4, 12, 29, 75, 0.6],
  Pakistan: [400, 252, 70, 8, 7, 35, 15, 43, 1.9],
  Afghanistan: [18, 43, 12, 5, 16, 52, 13, 28, 2.5],
  China: [19000, 1408, 90, 1, 5, 9, 28, 72, -0.2],
  India: [4100, 1460, 82, 5, 6, 18, 21, 54, 0.9],
  Russia: [2200, 144, 21, 9, 3, 10, 32, 64, -0.4],
  Germany: [4800, 84, 63, 2, 4, 15, 41, 81, 0.1],
  France: [3200, 68, 113, 2, 7, 15, 45, 80, 0.2],
  "Saudi Arabia": [1100, 35, 30, 2, 4, 10, 30, 73, 1.5],
  Turkey: [1350, 86, 26, 34, 9, 20, 27, 61, 0.3],
  Japan: [4200, 123, 240, 2, 3, 15, 36, 84, -0.6],
  Iran: [430, 91, 36, 32, 9, 26, 18, 55, 1],
  Brazil: [2200, 212, 88, 5, 7, 25, 33, 59, 0.4],
  Canada: [2250, 41, 110, 2, 6, 11, 39, 79, 1],
};
const ministries = [
  "Education",
  "Healthcare",
  "Infrastructure",
  "Defence",
  "Public services",
];
const clamp = (x, min = 0, max = 100) => Math.min(max, Math.max(min, x));
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
function migrate(old) {
  if (old.version === 1) return old;
  const [gdp, pop, debtRatio, inflation, jobs, poverty, tax, q] =
    profiles[old.country];
  const s = {
    ...old,
    version: 1,
    gdp,
    pop,
    debt: (gdp * debtRatio) / 100,
    inflation,
    jobs,
    poverty,
    tax,
    cash: gdp * 0.025,
    reserves: gdp * 0.1,
    approval: 55,
    stability: 65,
    happiness: 60,
    living: q,
    quality: ministries.map(() => q),
    budget: ministries.map(() => 100),
    growth: 2,
    week: 0,
    days: 0,
    events: [],
    series: [],
    shock: 0,
    tension: 25,
    war: 0,
    mandate: "Incumbent",
    partners: Object.fromEntries(
      Object.keys(profiles)
        .filter((c) => c !== old.country)
        .map((c, i) => [c, { relations: 40 + i * 3, status: "Neutral" }]),
    ),
    seed: Math.floor(Math.random() * 4294967296),
    used: [],
    report: "Select the diamond on the map to review your first decision.",
  };
  snapshot(s);
  return s;
}
function random(s) {
  s.seed = (Math.imul(1664525, s.seed) + 1013904223) >>> 0;
  return s.seed / 4294967296;
}
function fiscal(s) {
  const base = profiles[s.country][6];
  const leverage = s.debt / s.gdp;
  // Approximate low servicing costs on outstanding Japanese debt. Risk premiums track additional leverage.
  const interest =
    s.debt *
    ((s.country === "Japan" ? 0.006 : 0.018) +
      Math.max(0, leverage - profiles[s.country][2] / 100) * 0.012 +
      Math.max(0, s.inflation) * 0.001);
  const revenue =
    ((s.gdp * s.tax) / 100) * (1 - Math.max(0, s.tax - base) * 0.008);
  const spending =
    (s.gdp *
      ((base - 1) * (0.3 + 0.007 * mean(s.budget)) +
        0.07 * s.jobs +
        (s.war ? 4 : 0))) /
      100 +
    interest;
  return { revenue, spending, interest, balance: revenue - spending };
}
function fund(s, amount) {
  s.cash += amount;
  if (s.cash < 0) {
    s.debt -= s.cash;
    s.cash = 0;
  }
  const payment = Math.min(s.debt, Math.max(0, s.cash - 0.03 * s.gdp));
  s.debt -= payment;
  s.cash -= payment;
}
function record(s, message) {
  s.events.push({ date: s.date, message });
  s.report = message;
}
function decide(s, action, target, delta) {
  const key =
    action === "Budget"
      ? ministries[target]
      : action === "Tax"
        ? action
        : "Foreign policy";
  if (s.used.length >= 2 || s.used.includes(key))
    return "Advance a week to renew cabinet authority.";
  let msg;
  if (action === "Tax") {
    if (Math.abs(delta) !== 1 || s.tax + delta < 5 || s.tax + delta > 60)
      return "Tax limit reached.";
    s.tax += delta;
    s.approval = clamp(s.approval - 2 * delta);
    msg =
      "Effective tax set to " +
      s.tax +
      "%. Approval " +
      (delta > 0 ? "−2" : "+2") +
      " points.";
  } else if (action === "Budget") {
    if (
      !key ||
      Math.abs(delta) !== 10 ||
      Math.abs(s.budget[target] + delta - 100) > 50
    )
      return "Funding limit reached.";
    s.budget[target] += delta;
    msg =
      key +
      " funding set to " +
      s.budget[target] +
      "% of baseline. Service quality adjusts gradually.";
  } else {
    const p = s.partners[target];
    if (!Object.hasOwn(s.partners, target))
      return "Select a foreign government.";
    if (action === "Summit") {
      fund(s, -s.gdp * 0.0005);
      p.relations = clamp(p.relations + 12);
      s.tension = clamp(s.tension - 6);
    } else if (
      action === "Trade pact" &&
      p.relations >= 60 &&
      p.status === "Neutral"
    )
      p.status = "Trading";
    else if (action === "Sanctions" && p.status !== "Sanctioned") {
      p.status = "Sanctioned";
      p.relations = clamp(p.relations - 25);
      s.tension = clamp(s.tension + 18);
    } else if (action === "Normalize" && p.status !== "Neutral") {
      p.status = "Neutral";
      s.tension = clamp(s.tension - 4);
    } else
      return "Trade requires neutral status and relations of at least 60. Check current treaty status.";
    msg = action + " · " + target + " · Relations " + p.relations + "/100";
  }
  s.used.push(key);
  s.history.push(s.date.slice(0, 10) + " · " + msg);
  s.report = msg;
  return "";
}
function snapshot(s) {
  const {
    gdp,
    pop,
    approval,
    inflation,
    jobs,
    poverty,
    debt,
    date,
    stability,
    happiness,
    living,
  } = s;
  s.series.push({
    date,
    gdp,
    pop,
    approval,
    inflation,
    jobs,
    poverty,
    debt,
    stability,
    happiness,
    living,
  });
}
function polls(s) {
  const cityVote = mean(districts(s).cities.map((c) => c.trust));
  const share = clamp(
    s.approval * 0.6 + cityVote * 0.2 + s.stability * 0.2 - 5,
  );
  const split = clamp(0.55 + (s.jobs - 5) * 0.015, 0.35, 0.75);
  return [share, (100 - share) * split, (100 - share) * (1 - split)];
}
function tick(s) {
  s.week++;
  s.used = [];
  const [, , , , , initialPoor, base, q, demo] = profiles[s.country];
  const partners = Object.values(s.partners);
  const trade = partners.reduce(
    (n, p) =>
      n +
      (p.status === "Trading" ? 0.12 : p.status === "Sanctioned" ? -0.35 : 0),
    0,
  );
  const { balance } = fiscal(s);
  fund(s, balance / 52);
  s.quality = s.quality.map(
    (v, i) =>
      v + (clamp(q + (s.budget[i] - 100) * 0.6) - v) / (i === 0 ? 104 : 40),
  );
  const [education, health, roads, defence, services] = s.quality;
  const demand = (mean(s.budget) - 100) * 0.04 - (s.tax - base) * 0.18;
  s.growth = clamp(
    2.4 +
      (education + roads - 2 * q) * 0.055 +
      demand +
      trade +
      s.shock -
      0.16 * Math.max(0, s.inflation - 4) -
      Math.max(0, s.debt / s.gdp - 1.2) +
      (s.stability - 65) * 0.04 -
      (s.war ? 6 - defence * 0.03 : 0),
    -20,
    10,
  );
  s.gdp *= Math.pow(1 + s.growth / 100, 1 / 52);
  s.pop *=
    1 +
    (demo +
      (health - q) * 0.012 +
      (s.happiness - 60) * 0.01 -
      (s.war ? 2 : 0)) /
      5200;
  s.reserves = clamp(
    s.reserves + (s.gdp * (trade * 0.01 - (s.war ? 0.05 : 0))) / 52,
    0,
    s.gdp * 0.5,
  );
  s.inflation = clamp(
    s.inflation +
      (2.5 +
        demand -
        trade +
        Math.max(0, (-balance / s.gdp) * 100 - 5) * 0.45 +
        (s.war ? 5 : 0) -
        s.inflation) /
        45,
    -3,
    80,
  );
  s.jobs = clamp(s.jobs + (5 + demo - s.growth * 0.85 - s.jobs) / 40, 1, 45);
  s.poverty = clamp(
    s.poverty +
      (initialPoor +
        s.jobs -
        5 +
        (s.inflation - 3) * 0.4 -
        (services - q) * 0.55 -
        s.poverty) /
        52,
  );
  s.living = clamp(
    s.living +
      (mean([health, roads, services]) +
        initialPoor -
        s.poverty -
        s.inflation +
        3 -
        s.living) /
        26,
  );
  s.happiness = clamp(
    s.happiness +
      (54 +
        0.5 * s.living -
        s.jobs -
        s.poverty * 0.5 -
        s.inflation -
        (s.tax - base) * 0.7 -
        s.happiness) /
        16,
  );
  s.approval = clamp(
    s.approval +
      (s.happiness - 7 + s.growth * 2 - (s.war ? 12 : 0) - s.approval) / 12,
  );
  s.stability = clamp(
    s.stability +
      (20 +
        0.8 * s.approval +
        0.2 * services -
        0.25 * s.tension -
        s.stability) /
        24,
  );
  s.shock *= 0.95;
  s.tension = clamp(s.tension + (25 - s.tension) * 0.01);
  if (s.war && !--s.war) {
    s.tension = 25;
    record(s, "Ceasefire signed. Emergency defence spending ends.");
  }
  const risks = [
    [
      !s.war && s.tension > 50 ? (s.tension - 50) / 500 : 0,
      () => {
        s.war = 26;
        return "Regional conflict begins. Emergency spending rises by 4% of GDP for 26 weeks.";
      },
    ],
    [
      0.004 + Math.max(0, s.debt / s.gdp - 1) * 0.005,
      () => {
        s.shock -= 6;
        s.jobs += 2;
        return "Credit crisis. Lending freezes and unemployment rises by 2 points.";
      },
    ],
    [
      0.002 + Math.max(0, 50 - s.stability) / 400,
      () => {
        s.shock -= 2;
        s.stability = clamp(s.stability - 5);
        return "Mass protests disrupt transport. Stability falls by 5 points.";
      },
    ],
    [
      0.008,
      () => {
        fund(s, -s.gdp * 0.006);
        s.quality[2] = clamp(roads - 7);
        return "Flood damages roads. Relief costs 0.6% of GDP.";
      },
    ],
    [
      0.015,
      () => {
        s.tension = clamp(s.tension + 15);
        return "Regional naval dispute raises tension by 15 points.";
      },
    ],
    [
      0.018,
      () => {
        s.shock += 3;
        return "Export orders surge. Growth gains 3 points before gradually easing.";
      },
    ],
  ];
  let roll = random(s);
  for (const [chance, apply] of risks)
    if ((roll -= chance) < 0) {
      record(s, apply());
      break;
    }
  localWeek(s);
  if (s.week % 208 === 0) {
    const vote = clamp(polls(s)[0] + random(s) * 12 - 6);
    const winner = vote >= 50 ? "Incumbent" : "Opposition coalition";
    s.mandate = winner;
    if (vote < 50) {
      s.tax = base;
      s.budget.fill(100);
      s.approval = 52;
      s.stability = clamp(s.stability - 6);
    }
    record(
      s,
      "Election · Government " +
        vote.toFixed(1) +
        "%. " +
        winner +
        " wins." +
        (vote < 50
          ? " Lead the incoming cabinet with baseline fiscal policy."
          : ""),
    );
  }
  snapshot(s);
}
function advance(s, days, months) {
  districts(s);
  const previousEvents = s.events.length;
  const d = new Date(s.date),
    end = new Date(d),
    day = d.getUTCDate();
  end.setUTCMonth(end.getUTCMonth() + months, 1);
  end.setUTCDate(
    Math.min(
      day,
      new Date(
        Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0),
      ).getUTCDate(),
    ) + days,
  );
  s.report = "No major incidents. Review this week’s indicators.";
  while (d < end) {
    d.setUTCDate(d.getUTCDate() + 1);
    s.date = d.toISOString();
    if (++s.days === 7) {
      s.days = 0;
      tick(s);
    }
  }
  if (s.events.length - previousEvents > 1)
    s.report +=
      " See Journal for all " +
      (s.events.length - previousEvents) +
      " developments.";
  s.history.push(
    "Time advanced: " + (months ? months + " month(s)" : days + " days"),
  );
}
if (typeof module !== "undefined")
  module.exports = { profiles, migrate, advance, decide, fiscal };

// ISO numeric code and city coordinates (longitude, latitude).
const places = {
  "United Kingdom": [
    "826",
    ["London", -0.13, 51.5],
    ["Manchester", -2.24, 53.48],
    ["Edinburgh", -3.19, 55.95],
  ],
  "United States": [
    "840",
    ["Washington", -77, 38.9],
    ["Chicago", -87.63, 41.88],
    ["Los Angeles", -118.24, 34.05],
  ],
  Pakistan: [
    "586",
    ["Islamabad", 73, 33.7],
    ["Karachi", 67, 24.86],
    ["Multan", 71.47, 30.2],
  ],
  Afghanistan: [
    "004",
    ["Kabul", 69.2, 34.5],
    ["Herat", 62.2, 34.35],
    ["Kandahar", 65.7, 31.63],
  ],
  China: [
    "156",
    ["Beijing", 116.4, 39.9],
    ["Shanghai", 121.47, 31.23],
    ["Chengdu", 104.07, 30.67],
  ],
  India: [
    "356",
    ["New Delhi", 77.2, 28.61],
    ["Mumbai", 72.88, 19.08],
    ["Kolkata", 88.36, 22.57],
  ],
  Russia: [
    "643",
    ["Moscow", 37.62, 55.75],
    ["Kazan", 49.12, 55.8],
    ["Novosibirsk", 82.92, 55.03],
  ],
  Germany: [
    "276",
    ["Berlin", 13.4, 52.52],
    ["Cologne", 6.96, 50.94],
    ["Munich", 11.58, 48.14],
  ],
  France: [
    "250",
    ["Paris", 2.35, 48.86],
    ["Lyon", 4.84, 45.76],
    ["Bordeaux", -0.58, 44.84],
  ],
  "Saudi Arabia": [
    "682",
    ["Riyadh", 46.7, 24.71],
    ["Jeddah", 39.2, 21.49],
    ["Tabuk", 36.57, 28.38],
  ],
  Turkey: [
    "792",
    ["Ankara", 32.86, 39.93],
    ["Istanbul", 28.98, 41],
    ["Adana", 35.32, 37],
  ],
  Japan: [
    "392",
    ["Tokyo", 139.69, 35.69],
    ["Osaka", 135.5, 34.69],
    ["Sapporo", 141.35, 43.06],
  ],
  Iran: [
    "364",
    ["Tehran", 51.4, 35.69],
    ["Shiraz", 52.53, 29.59],
    ["Mashhad", 59.61, 36.3],
  ],
  Brazil: [
    "076",
    ["Brasília", -47.88, -15.79],
    ["São Paulo", -46.63, -23.55],
    ["Recife", -34.88, -8.05],
  ],
  Canada: [
    "124",
    ["Ottawa", -75.7, 45.42],
    ["Vancouver", -123.12, 49.28],
    ["Winnipeg", -97.14, 49.9],
  ],
};
// Headline, local impact, temporary response, capital project, ministry.
const cases = [
  [
    "Rent shock",
    "Rents are rising faster than wages. Families face eviction.",
    "Offer rent vouchers",
    "Build public housing",
    4,
  ],
  [
    "Hospital overload",
    "Emergency wards are diverting ambulances to other districts.",
    "Pay for extra shifts",
    "Expand the hospital",
    1,
  ],
  [
    "Freight bottleneck",
    "A failing rail junction is delaying factory deliveries.",
    "Subsidise road freight",
    "Rebuild the junction",
    2,
  ],
  [
    "Skills shortage",
    "Local firms have vacancies but few qualified applicants.",
    "Fund apprenticeships",
    "Open a technical college",
    0,
  ],
  [
    "Water restrictions",
    "Leaking mains have forced schools and businesses to ration water.",
    "Supply water tanks",
    "Replace water mains",
    2,
  ],
  [
    "School overcrowding",
    "New arrivals have pushed classrooms beyond capacity.",
    "Rent classrooms",
    "Build a school",
    0,
  ],
];
function districts(s) {
  if (s.local) return s.local;
  const index = s.seed % 3;
  return (s.local = {
    cities: places[s.country]
      .slice(1)
      .map(([name]) => ({
        name,
        trust: Math.round(s.approval),
        projects: 0,
        work: null,
      })),
    index,
    issue: Math.floor(s.seed / 3) % cases.length,
    deadline: s.week + 4,
    next: s.week + 8,
    delivered: 0,
  });
}
function price(s, long) {
  const a = districts(s);
  return (
    (Math.min(s.gdp, 5000) * (long ? 0.0006 : 0.00012)) /
    (1 + 0.1 * Math.min(3, a.cities[a.index].projects))
  );
}
function respond(s, long) {
  const a = districts(s),
    city = a.cities[a.index];
  if (!a.deadline || s.used.length >= 2) return false;
  const cost = price(s, long),
    issue = cases[a.issue];
  fund(s, -cost);
  s.used.push("Local");
  if (long) city.work = { due: s.week + 6, issue: a.issue };
  else {
    city.trust = clamp(city.trust + 6);
    s.approval = clamp(s.approval + 1);
  }
  a.deadline = null;
  record(
    s,
    city.name +
      " · " +
      issue[long ? 3 : 2] +
      (long
        ? " approved. Completion in six weeks."
        : " approved. Local support +6."),
  );
  s.history.push(s.date.slice(0, 10) + " · " + s.report);
  return true;
}
function localWeek(s) {
  const a = districts(s);
  for (const c of a.cities) {
    if (c.work && c.work.due <= s.week) {
      const issue = cases[c.work.issue],
        i = issue[4];
      c.work = null;
      c.projects++;
      a.delivered++;
      if (!a.united && a.cities.every((t) => t.projects)) {
        a.united = true;
        s.stability = clamp(s.stability + 5);
        record(
          s,
          "National investment goal met. All three cities have a completed project. Stability +5.",
        );
      }
      c.trust = clamp(c.trust + 10);
      s.quality[i] = clamp(s.quality[i] + 2);
      s.approval = clamp(s.approval + 1.5);
      record(
        s,
        c.name +
          " · " +
          issue[3] +
          " completed. " +
          ministries[i] +
          " quality +2.",
      );
    }
    c.trust = clamp(c.trust + (s.approval - c.trust) / 52);
  }
  if (a.deadline && s.week >= a.deadline) {
    const c = a.cities[a.index];
    c.trust = clamp(c.trust - 8);
    s.approval = clamp(s.approval - 1);
    s.shock -= 0.35;
    a.deadline = null;
    record(
      s,
      c.name +
        " · " +
        cases[a.issue][0] +
        " went unresolved. Support fell and businesses lost output.",
    );
  }
  if (s.week >= a.next) {
    const candidates = a.cities
      .map((c, i) => ({ c, i }))
      .filter(({ c }) => !c.work);
    a.index = candidates.sort((x, y) => x.c.trust - y.c.trust)[
      random(s) < 0.55 ? 0 : Math.floor(random(s) * candidates.length)
    ].i;
    // Underperforming ministries and high inflation increase pressure on local services.
    const weights = cases.map((item, i) =>
      i === a.issue
        ? 0
        : clamp(
            1 +
              (profiles[s.country][7] - s.quality[item[4]]) / 20 +
              (i === 0 ? Math.max(0, s.inflation - 3) / 8 : 0),
            0.25,
            4,
          ),
    );
    let draw = random(s) * weights.reduce((sum, w) => sum + w, 0);
    a.issue = weights.findIndex((w) => (draw -= w) < 0);
    a.deadline = s.week + 4;
    a.next = s.week + 8;
    record(
      s,
      a.cities[a.index].name +
        " · " +
        cases[a.issue][0] +
        ". Respond within four weeks.",
    );
  }
}
if (typeof module !== "undefined")
  Object.assign(module.exports, { districts, respond, places });
