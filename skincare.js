const APP_VERSION = typeof globalThis.APP_VERSION === "string" ? globalThis.APP_VERSION : "v1.6.2";
const STORAGE_KEY = "bulk_tracker_v1_6_skincare";
const MWF_SUN = new Set([0, 1, 3, 5]); // Sun, Mon, Wed, Fri
const SLOTS = ["AM", "MIDDAY", "PM"];

const FALLBACK_ITEMS = [
  {
    id: "am_cleanser",
    slot: "AM",
    order: 1,
    product_name: "Re'equil Oil Control Face Wash (150 ml)",
    schedule: "daily",
    how_to_use: "Massage onto damp skin for 30-60 seconds, rinse, pat dry.",
    done_today: false
  },
  {
    id: "am_vit_c",
    slot: "AM",
    order: 2,
    product_name: "Minimalist Vitamin C 16% + E + Ferulic",
    schedule: "daily",
    how_to_use: "Press 2-3 drops onto dry face; let absorb for ~1 minute.",
    done_today: false
  },
  {
    id: "am_face_spf",
    slot: "AM",
    order: 3,
    product_name: "Minimalist SPF 60 PA++++ Sunscreen",
    schedule: "daily",
    how_to_use: "Apply 2 fingers' worth on face and neck 15 min before sun (skip extra moisturizer if humid).",
    done_today: false
  },
  {
    id: "am_body_spf",
    slot: "AM",
    order: 4,
    product_name: "SunScoop 5% Niacinamide Daily Moisture Sunscreen Body Lotion (200 ml)",
    schedule: "daily",
    how_to_use: "Coat exposed forearms and backs of hands; wait 2-3 minutes to dry down.",
    done_today: false
  },
  {
    id: "am_upf_layer",
    slot: "AM",
    order: 5,
    product_name: "UPF 50+ Full-Sleeve Base Top / Sleeves",
    schedule: "daily",
    how_to_use: "Pull on after lotion dries; keep zipped or aligned at the cuffs.",
    done_today: false
  },
  {
    id: "midday_shield",
    slot: "MIDDAY",
    order: 1,
    product_name: "Transit Shield (UPF 50+ Coverage)",
    schedule: "daily",
    how_to_use: "Keep full-sleeve UPF 50+ coverage on; rinse with water if heavy dust/sweat builds up before reapplying SPF.",
    done_today: false
  },
  {
    id: "pm_cleanser",
    slot: "PM",
    order: 1,
    product_name: "Re'equil Oil Control Face Wash (150 ml)",
    schedule: "daily",
    how_to_use: "Wash thoroughly to lift dust, sweat, and SPF 60.",
    done_today: false
  },
  {
    id: "pm_bha",
    slot: "PM",
    order: 2,
    product_name: "Minimalist Salicylic Acid 2% Serum",
    schedule: "MWFSun",
    how_to_use: "Apply a thin layer on dry skin on Mon/Wed/Fri/Sun only; skip on freshly shaved areas.",
    done_today: false
  },
  {
    id: "pm_moisturizer",
    slot: "PM",
    order: 3,
    product_name: "Minimalist Vitamin B5 10% Moisturizer",
    schedule: "daily",
    how_to_use: "Smooth a pea-sized amount over damp skin to seal hydration.",
    done_today: false
  }
];

function isScheduledToday(schedule) {
  return schedule === "daily" ? true : MWF_SUN.has(new Date().getDay());
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export async function initSkincareTracker(containerId = "skincare-module") {
  const root = document.getElementById(containerId);
  if (!root) return;

  let items = FALLBACK_ITEMS;
  try {
    const res = await fetch("./skincare_routine_v1_6.json", { cache: "no-store" });
    if (res.ok) {
      const config = await res.json();
      if (Array.isArray(config.items) && config.items.length) items = config.items;
    }
  } catch {}

  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}"); } catch {}

  const steps = items.map((s) => ({
    ...s,
    done_today: Boolean(saved[s.id] ?? s.done_today),
  }));

  let activeFilter = "ALL";
  const openTips = new Set();

  const persist = () => {
    const map = Object.fromEntries(steps.map((s) => [s.id, s.done_today]));
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(map)); } catch {}
  };

  const render = () => {
    const active = steps.filter((s) => isScheduledToday(s.schedule));
    const doneCount = active.filter((s) => s.done_today).length;
    const pct = active.length ? Math.round((doneCount / active.length) * 100) : 0;
    const visibleSlots = activeFilter === "ALL" ? SLOTS : [activeFilter];

    const heroExists = Boolean(root.querySelector("[data-skincare-hero]"));

    if (!heroExists) {
      root.innerHTML = `
        <div class="panel w-hero" data-skincare-hero>
          <div class="w-wave-wrap" aria-hidden="true">
            <div class="w-fill" data-skincare-fill style="height:${pct}%"></div>
            <div class="w-wave"></div>
            <div class="w-wave w2"></div>
          </div>
          <div class="row">
            <div>
              <div class="mute caps">Skin Care</div>
              <div class="big" data-skincare-count>${doneCount} <span class="mute">/ ${active.length}</span></div>
            </div>
            <button type="button" class="small dim" data-reset>Reset</button>
          </div>
          <div class="bar water"><i data-skincare-bar style="width:${pct}%"></i></div>
          <div class="grid4">
            ${["ALL", ...SLOTS].map((tab) => `
              <button type="button" class="small" data-tab="${tab}" aria-pressed="${activeFilter === tab}">${tab}</button>
            `).join("")}
          </div>
        </div>
        <div data-skincare-lists></div>
      `;

      root.querySelector("[data-reset]")?.addEventListener("click", () => {
        steps.forEach((s) => (s.done_today = false));
        persist();
        render();
      });

      root.querySelectorAll("[data-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
          activeFilter = btn.dataset.tab;
          render();
        });
      });
    } else {
      const countEl = root.querySelector("[data-skincare-count]");
      const fillEl = root.querySelector("[data-skincare-fill]");
      const barEl = root.querySelector("[data-skincare-bar]");
      if (countEl) countEl.innerHTML = `${doneCount} <span class="mute">/ ${active.length}</span>`;
      requestAnimationFrame(() => {
        if (fillEl) fillEl.style.height = `${pct}%`;
        if (barEl) barEl.style.width = `${pct}%`;
      });
      root.querySelectorAll("[data-tab]").forEach((btn) => {
        btn.setAttribute("aria-pressed", String(btn.dataset.tab === activeFilter));
      });
    }

    const listsEl = root.querySelector("[data-skincare-lists]");
    if (!listsEl) return;

    listsEl.innerHTML = visibleSlots.map((slot) => {
      const slotSteps = active.filter((s) => s.slot === slot).sort((a, b) => a.order - b.order);
      const slotDone = slotSteps.filter((s) => s.done_today).length;
      return `
        <div class="panel list" style="margin-top:14px">
          <div class="item">
            <div class="grow">
              <h3 class="caps">${slot}</h3>
              <span class="mute">${slotDone}/${slotSteps.length} complete</span>
            </div>
          </div>
          ${slotSteps.map((s) => {
            const tipOpen = openTips.has(s.id);
            return `
              <div class="item wrap">
                <button type="button" class="step" data-toggle="${s.id}" aria-pressed="${s.done_today}" aria-label="Toggle ${escapeHtml(s.product_name)}">${s.done_today ? "✓" : "○"}</button>
                <div class="grow">
                  <strong>${escapeHtml(s.product_name)}</strong>
                  <span class="mute">${s.schedule === "daily" ? "Daily" : "Mon / Wed / Fri / Sun"}</span>
                </div>
                <button type="button" class="icon dim" data-info="${s.id}" aria-expanded="${tipOpen}" aria-label="How to use ${escapeHtml(s.product_name)}">i</button>
                ${tipOpen ? `<div class="mute" style="flex-basis:100%;padding:8px 10px;background:var(--well);border-left:2px solid var(--accent)">${escapeHtml(s.how_to_use)}</div>` : ""}
              </div>
            `;
          }).join("")}
        </div>
      `;
    }).join("");

    listsEl.querySelectorAll("[data-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const step = steps.find((s) => s.id === btn.dataset.toggle);
        if (!step) return;
        step.done_today = !step.done_today;
        persist();
        render();
      });
    });

    listsEl.querySelectorAll("[data-info]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.info;
        if (openTips.has(id)) openTips.delete(id);
        else openTips.add(id);
        render();
      });
    });
  };

  render();
}

document.addEventListener("DOMContentLoaded", () => initSkincareTracker());