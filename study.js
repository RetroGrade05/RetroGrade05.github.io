// Working Projects page. Everything is derived from the embedded schedule
// at view time, so a deadline turns "late" on its own even if I never redeploy.
(() => {
  const el = document.getElementById("study-data");
  if (!el) return;
  const data = JSON.parse(el.textContent);
  const DAY = 864e5;
  // ?now=2027-01-03 previews the page at another date
  const q = new URLSearchParams(location.search).get("now");
  const now = q ? new Date(q + "T12:00:00") : new Date();

  const h = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "class") n.className = v;
      else if (k === "style") n.style.cssText = v;
      else n.setAttribute(k, v);
    }
    for (const k of kids.flat()) n.append(k instanceof Node ? k : document.createTextNode(k));
    return n;
  };
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const parseDay = (s) => new Date(s + "T00:00:00");
  const monday = (d) => { const m = new Date(d); m.setHours(0, 0, 0, 0); m.setDate(m.getDate() - ((m.getDay() + 6) % 7)); return m; };
  const addDays = (d, n) => { const m = new Date(d); m.setDate(m.getDate() + n); return m; };
  const fmtDay = (d) => d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  const span = (ms) => {
    const a = Math.abs(ms), d = Math.floor(a / DAY), hr = Math.floor((a % DAY) / 36e5);
    return d ? `${d}d ${hr}h` : `${hr}h ${Math.floor((a % 36e5) / 6e4)}m`;
  };

  const courses = Object.fromEntries(data.courses.map((c) => [c.id, c]));
  const termOf = (d) => data.terms.find((t) => parseDay(t.start) <= d && d < addDays(parseDay(t.end), 1));

  // ---- status of every item ----
  const items = data.items.map((it) => {
    const due = new Date(new Date(it.due).getTime() + (it.pass ? data.late_pass_hours * 36e5 : 0));
    const release = new Date(it.release);
    const turned = it.turned_in && new Date(it.turned_in) <= now ? new Date(it.turned_in) : null;
    const reviewed = it.reviewed && new Date(it.reviewed) <= now;
    let status;
    if (turned) status = it.kind === "homework" && !reviewed ? "submitted" : "done";
    else if (now > due) status = "late";
    else if (now >= release) status = "open";
    else status = "upcoming";
    const onTime = turned ? turned <= due : status === "late" ? false : null;
    return { ...it, dueAt: due, releaseAt: release, turned, status, onTime, term: termOf(new Date(it.due)) };
  });
  const finished = (i) => i.status === "done" || i.status === "submitted";

  // ---- hours per day ----
  const perDay = {};
  for (const r of data.hours) if (parseDay(r.date) <= now) perDay[r.date] = (perDay[r.date] || 0) + r.hours;
  const weekHours = (mon) => { let s = 0; for (let k = 0; k < 7; k++) s += perDay[ymd(addDays(mon, k))] || 0; return s; };

  // ---- stats row ----
  const term = termOf(now) || data.terms.find((t) => parseDay(t.start) > now) || data.terms[data.terms.length - 1];
  const thisWeek = weekHours(monday(now));
  const target = (termOf(monday(now)) || term).weekly_hours;
  const dueSoFar = items.filter((i) => i.onTime !== null);
  const onTimeN = dueSoFar.filter((i) => i.onTime).length;
  const termItems = items.filter((i) => i.term === term);
  const passesUsed = items.filter((i) => i.pass && i.term === term).length;
  const pips = h("span", { class: "pips" },
    Array.from({ length: term.late_passes }, (_, k) => h("i", { class: k < term.late_passes - passesUsed ? "on" : "" })));
  const stat = (num, label) => h("div", { class: "stat" }, h("span", { class: "stat-num" }, num), h("span", { class: "stat-label" }, label));
  document.getElementById("st-stats").append(
    stat(`${+thisWeek.toFixed(1)} / ${target} h`, "This week"),
    stat(dueSoFar.length ? `${Math.round((100 * onTimeN) / dueSoFar.length)}%` : "--", `On time (${onTimeN}/${dueSoFar.length})`),
    stat(`${termItems.filter(finished).length} / ${termItems.length}`, `Done, ${term.name}`),
    stat(pips, `Late passes left`),
  );
  document.getElementById("st-week-note").textContent =
    `${term.name}: target ${term.weekly_hours} h/week. Weeks start Monday.`;

  // ---- heatmap ----
  const heat = document.getElementById("st-heat");
  const first = monday(parseDay(data.terms[0].start));
  const last = parseDay(data.terms[data.terms.length - 1].end);
  const today = ymd(now);
  const level = (x) => (x <= 0 ? 0 : x < 1 ? 1 : x < 2.5 ? 2 : x < 4 ? 3 : 4);
  let prevMonth = -1;
  for (let mon = first; mon <= last; mon = addDays(mon, 7)) {
    const col = h("div", { class: "heat-col" });
    const label = mon.getMonth() !== prevMonth ? mon.toLocaleDateString("en-US", { month: "short" }) : "";
    prevMonth = mon.getMonth();
    col.append(h("span", { class: "heat-month" }, label));
    for (let k = 0; k < 7; k++) {
      const d = addDays(mon, k), key = ymd(d), x = perDay[key] || 0;
      const cls = [`cell l${level(x)}`];
      if (d > now && key !== today) cls.push("future");
      if (key === today) cls.push("today");
      col.append(h("span", { class: cls.join(" "), title: `${fmtDay(d)}: ${+x.toFixed(2)} h` }));
    }
    const wk = weekHours(mon), t = (termOf(mon) || termOf(addDays(mon, 6)) || term).weekly_hours;
    const pct = Math.min(1, wk / t);
    const bar = h("span", { class: "heat-bar" + (wk >= t ? " met" : "") + (mon > now ? " future" : ""), title: `Week of ${fmtDay(mon)}: ${+wk.toFixed(1)} / ${t} h` },
      h("span", { style: `width:${pct * 100}%` }));
    col.append(bar);
    heat.append(col);
  }

  // ---- calendar: this month and next ----
  const cal = document.getElementById("st-cal");
  const byDay = {};
  for (const i of items) (byDay[ymd(i.dueAt)] ||= []).push(i);
  for (let m = 0; m < 2; m++) {
    const start = new Date(now.getFullYear(), now.getMonth() + m, 1);
    const grid = h("div", { class: "cal-grid" }, ["M", "T", "W", "T", "F", "S", "S"].map((d) => h("span", { class: "cal-dow" }, d)));
    for (let k = 0; k < (start.getDay() + 6) % 7; k++) grid.append(h("span", { class: "cal-pad" }));
    for (let d = new Date(start); d.getMonth() === start.getMonth(); d = addDays(d, 1)) {
      const key = ymd(d), due = byDay[key] || [];
      const cell = h("span", { class: "cal-day" + (key === today ? " today" : "") + (d < parseDay(today) ? " past" : "") },
        h("b", {}, String(d.getDate())),
        h("span", { class: "cal-dots" }, due.map((i) => h("i", { class: `dot ${i.status}`, style: `--c:${courses[i.course].color}` }))));
      if (due.length) cell.title = due.map((i) => `${courses[i.course].short || courses[i.course].name}: ${i.title} (${i.status})`).join("\n");
      grid.append(cell);
    }
    cal.append(h("div", { class: "cal-month" }, h("p", { class: "cal-title" }, start.toLocaleDateString("en-US", { month: "long", year: "numeric" })), grid));
  }

  // ---- agenda ----
  const statusLabel = { done: "done", submitted: "in review", late: "late", open: "open", upcoming: "upcoming" };
  const chip = (i) => {
    let text = statusLabel[i.status];
    if (i.status === "done" || i.status === "submitted") text += i.onTime ? " · on time" : " · late";
    return h("span", { class: `st st-${i.status}${finished(i) && !i.onTime ? " st-was-late" : ""}` }, text);
  };
  const agenda = document.getElementById("st-agenda");
  const next = items.filter((i) => i.status === "late" || i.status === "open" || i.status === "upcoming")
    .sort((a, b) => a.dueAt - b.dueAt).slice(0, 7);
  for (const i of next) {
    const left = i.dueAt - now;
    agenda.append(h("li", { style: `--c:${courses[i.course].color}` },
      h("div", { class: "ag-top" }, h("span", { class: "ag-course" }, courses[i.course].short || courses[i.course].name), chip(i)),
      h("div", { class: "ag-title" }, i.title, i.pass ? h("span", { class: "ag-pass" }, " +48 h pass") : ""),
      h("div", { class: "ag-when muted" }, `${fmtDay(i.dueAt)} · ${left > 0 ? "due in " + span(left) : "late by " + span(left)}`)));
  }
  if (!next.length) agenda.append(h("li", {}, "Nothing due. Suspicious."));

  // ---- course cards ----
  const wrap = document.getElementById("st-courses");
  for (const c of data.courses) {
    const mine = items.filter((i) => i.course === c.id);
    const done = mine.filter(finished).length;
    wrap.append(h("article", { class: "course panel", style: `--c:${c.color}` },
      h("div", { class: "course-head" }, h("h3", {}, c.name), h("span", { class: "chips" }, h("span", {}, c.kind === "pcb" ? "board" : "study"))),
      h("div", { class: "bar", title: `${done} of ${mine.length} done` }, h("span", { style: `width:${(100 * done) / mine.length}%` })),
      h("p", { class: "muted small" }, `${done} / ${mine.length} done`),
      h("ul", { class: "course-items" }, mine.map((i) => h("li", { class: `ci-${i.status}` },
        h("span", { class: "ci-title" }, i.link ? h("a", { href: i.link }, i.title) : i.title),
        h("span", { class: "ci-meta" }, h("span", { class: "muted" }, i.dueAt.toLocaleDateString("en-US", { month: "short", day: "numeric" })), chip(i)))))));
  }

  document.getElementById("st-generated").textContent =
    `Schedule data from ${new Date(data.generated).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}. Statuses are computed in your browser.` +
    (q ? ` Previewing as of ${q}.` : "");
})();
