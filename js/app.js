/* Moving Co. quote builder.
 * PRICES are blank on purpose: the buyer has not given rates yet.
 * Fill in numbers here later. While a value is null, the estimate says "Prices not set yet".
 */
const PRICES = {
  base: { local: null, long: null, packing: null, unpacking: null, storage: null, single: null, office: null },
  truck: { "10": null, "15": null, "20": null, "26": null },   // per truck
  perMover: null,                                              // per mover, per hour
  perHour: null,                                               // hours billed (estimate)
  perMile: null,                                               // long-distance only
  extras: {
    materials: null, fullpack: null, disassembly: null, stairs: null, elevator: null,
    piano: null, fragile: null, sameday: null, weekend: null, pets: null
  },
  storagePerDay: { "0": null, "7": null, "30": null, "90": null },
  insurance: { basic: null, standard: null, full: null }
};

const LABELS = {
  service: { local: "Local move", long: "Long-distance", packing: "Packing only", unpacking: "Unpacking only", storage: "Storage", single: "Single item", office: "Office move" },
  home: { studio: "Studio", "1br": "1 bedroom", "2br": "2 bedroom", "3br": "3 bedroom", "4br": "4+ bedroom", custom: "Custom list" },
  extra: { materials: "Packing materials", fullpack: "Full packing", disassembly: "Disassembly", stairs: "Stairs", elevator: "Elevator", piano: "Piano or safe", fragile: "Fragile items", sameday: "Same-day", weekend: "Weekend/holiday", pets: "Pet-friendly" }
};

const form = document.getElementById("quote-form");
const panels = [...form.querySelectorAll(".panel")];
const steps = [...document.querySelectorAll(".step")];
let current = 1;

/* ---------- Step navigation ---------- */
function showStep(n) {
  current = n;
  panels.forEach(p => p.classList.toggle("is-active", Number(p.dataset.panel) === n));
  steps.forEach(s => {
    const k = Number(s.dataset.step);
    s.classList.toggle("is-active", k === n);
    s.classList.toggle("is-done", k < n);
    if (k === n) s.setAttribute("aria-current", "step"); else s.removeAttribute("aria-current");
  });
  const active = panels.find(p => Number(p.dataset.panel) === n);
  const first = active.querySelector("input, select, textarea");
  if (first) first.focus({ preventScroll: true });
}

form.addEventListener("click", e => {
  if (e.target.matches("[data-next]")) {
    if (validatePanel(current)) showStep(current + 1);
  }
  if (e.target.matches("[data-back]")) showStep(current - 1);
});

steps.forEach(s => s.addEventListener("click", () => {
  const target = Number(s.dataset.step);
  if (target < current) showStep(target);
}));

/* ---------- Validation (error prevention) ---------- */
function validatePanel(n) {
  const panel = panels.find(p => Number(p.dataset.panel) === n);
  if (n === 1) {
    const date = form.date;
    const flexible = form.flexible.checked;
    let msg = "";
    if (!flexible && !date.value) msg = "Pick a date, or tick 'flexible'.";
    else if (date.value && date.value < todayISO()) msg = "That date has passed. Pick a future date.";
    date.setCustomValidity(msg);
    if (msg) { date.reportValidity(); return false; }
    return true;
  }
  if (n === 3) {
    const ok = panel.querySelectorAll("input[required]");
    for (const el of ok) if (!el.checkValidity()) { el.reportValidity(); return false; }
    return true;
  }
  return true;
}

function todayISO() {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
}

/* Disable past dates in the picker */
form.date.min = todayISO();

/* ---------- Live summary + estimate ---------- */
function read() {
  const fd = new FormData(form);
  return {
    service: fd.get("service"),
    home: fd.get("home"),
    truck: fd.get("truck"),
    crew: Number(fd.get("crew")),
    date: fd.get("date"),
    window: fd.get("window"),
    extras: fd.getAll("extra"),
    storageDays: fd.get("storage-days"),
    insurance: fd.get("insurance")
  };
}

function estimate(v) {
  const needed = [
    PRICES.base[v.service], PRICES.truck[v.truck], PRICES.perMover, PRICES.perHour, PRICES.insurance[v.insurance]
  ];
  if (needed.some(x => x === null)) return null;

  let total = PRICES.base[v.service] + PRICES.truck[v.truck]
    + PRICES.perMover * v.crew * PRICES.perHour + PRICES.insurance[v.insurance];
  for (const x of v.extras) {
    if (PRICES.extras[x] === null) return null;
    total += PRICES.extras[x];
  }
  if (v.storageDays !== "0") {
    if (PRICES.storagePerDay[v.storageDays] === null) return null;
    total += PRICES.storagePerDay[v.storageDays];
  }
  return total;
}

const CURRENCY = "₱"; // change to the buyer's currency symbol
function money(n) {
  return CURRENCY + n.toLocaleString("en-US", { maximumFractionDigits: 0 });
}

function render() {
  const v = read();
  document.getElementById("s-service").textContent = LABELS.service[v.service];
  document.getElementById("s-home").textContent = LABELS.home[v.home];
  document.getElementById("s-truck").textContent = v.truck + " ft";
  document.getElementById("s-crew").textContent = v.crew + (v.crew === 1 ? " mover" : " movers");
  document.getElementById("s-date").textContent = v.date
    ? new Date(v.date + "T00:00").toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" }) + " · " + v.window
    : (form.flexible.checked ? "Flexible" : "Not set");
  const extras = v.extras.map(x => LABELS.extra[x]);
  if (v.storageDays !== "0") extras.push("Storage " + v.storageDays + " days");
  document.getElementById("s-extras").textContent = extras.length ? extras.join(", ") : "None";

  const total = estimate(v);
  document.getElementById("s-total").textContent = total === null ? "Prices not set yet" : money(total);
}

form.addEventListener("input", render);
form.addEventListener("change", render);
render();

/* ---------- Submit ---------- */
form.addEventListener("submit", e => {
  e.preventDefault();
  const error = document.getElementById("form-error");
  if (!form.checkValidity()) {
    error.textContent = "Please fill in the highlighted fields.";
    error.hidden = false;
    form.reportValidity();
    return;
  }
  error.hidden = true;

  // No backend yet. When the buyer has an email service (e.g. Web3Forms), POST the form here.
  const done = document.getElementById("done");
  panels.forEach(p => p.classList.remove("is-active"));
  steps.forEach(s => s.classList.add("is-done"));
  done.hidden = false;
  done.focus();
});

document.getElementById("restart").addEventListener("click", () => {
  form.reset();
  document.getElementById("done").hidden = true;
  form.date.min = todayISO();
  steps.forEach(s => s.classList.remove("is-done"));
  showStep(1);
  render();
});

/* ---------- Scroll reveals (skipped for reduced motion) ---------- */
const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
if (!reduce && "IntersectionObserver" in window) {
  const io = new IntersectionObserver(entries => {
    entries.forEach(en => { if (en.isIntersecting) { en.target.classList.add("is-visible"); io.unobserve(en.target); } });
  }, { threshold: 0.15 });
  document.querySelectorAll(".reveal").forEach(el => io.observe(el));
} else {
  document.querySelectorAll(".reveal").forEach(el => el.classList.add("is-visible"));
}
