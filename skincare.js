const STORAGE_KEY = "bulk_tracker_v1_6_skincare";
const MWF_SUN = new Set([0, 1, 3, 5]); // Sun, Mon, Wed, Fri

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

  const persist = () => {
    const map = Object.fromEntries(steps.map((s) => [s.id, s.done_today]));
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(map)); } catch {}
  };

  const render = () => {
    const active = steps.filter((s) => isScheduledToday(s.schedule));
    const doneCount = active.filter((s) => s.done_today).length;

    root.innerHTML = `
      <div class="skincare-card">
        <div class="skincare-head">
          <h3>Skin Care (v1.6)</h3>
          <span>${doneCount}/${active.length}</span>
          <button type="button" data-reset>Reset</button>
        </div>
        ${["AM", "MIDDAY", "PM"].map((slot) => {
          const slotItems = active.filter((s) => s.slot === slot).sort((a, b) => a.order - b.order);
          return `
            <div class="skincare-slot">
              <h4>${slot}</h4>
              ${slotItems.map((s) => `
                <div class="skincare-row">
                  <button type="button" data-toggle="${s.id}">${s.done_today ? "✓" : "○"} ${s.product_name}</button>
                  <button type="button" data-info="${s.id}" aria-label="How to use">i</button>
                  <p class="skincare-tip" data-tip="${s.id}" hidden>${s.how_to_use}</p>
                </div>
              `).join("")}
            </div>
          `;
        }).join("")}
      </div>
    `;

    root.querySelector("[data-reset]")?.addEventListener("click", () => {
      steps.forEach((s) => (s.done_today = false));
      persist();
      render();
    });

    root.querySelectorAll("[data-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const step = steps.find((s) => s.id === btn.dataset.toggle);
        if (!step) return;
        step.done_today = !step.done_today;
        persist();
        render();
      });
    });

    root.querySelectorAll("[data-info]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tip = root.querySelector(`[data-tip="${btn.dataset.info}"]`);
        if (tip) tip.hidden = !tip.hidden;
      });
    });
  };

  render();
}

document.addEventListener("DOMContentLoaded", () => initSkincareTracker());