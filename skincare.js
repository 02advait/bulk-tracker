import React, { useEffect, useMemo, useState } from "react";

export type Slot = "AM" | "MIDDAY" | "PM";
export type Schedule = "daily" | "MWFSun";

export interface SkincareStep {
  id: string;
  slot: Slot;
  order: number;
  product_name: string;
  schedule: Schedule;
  how_to_use: string;
  done_today: boolean;
}

const STORAGE_KEY = "bulk_tracker_v1_6_skincare";

export const DEFAULT_SKINCARE_STEPS: SkincareStep[] = [
  {
    id: "am_cleanser",
    slot: "AM",
    order: 1,
    product_name: "Re'equil Oil Control Face Wash (150 ml)",
    schedule: "daily",
    how_to_use: "Massage onto damp skin for 30-60 seconds, rinse, pat dry.",
    done_today: false,
  },
  {
    id: "am_vit_c",
    slot: "AM",
    order: 2,
    product_name: "Minimalist Vitamin C 16% + E + Ferulic",
    schedule: "daily",
    how_to_use: "Press 2-3 drops onto dry face; let absorb for ~1 minute.",
    done_today: false,
  },
  {
    id: "am_face_spf",
    slot: "AM",
    order: 3,
    product_name: "Minimalist SPF 60 PA++++ Sunscreen",
    schedule: "daily",
    how_to_use: "Apply 2 fingers' worth on face and neck 15 min before sun (skip extra moisturizer if humid).",
    done_today: false,
  },
  {
    id: "am_body_spf",
    slot: "AM",
    order: 4,
    product_name: "SunScoop 5% Niacinamide Daily Moisture Sunscreen Body Lotion (200 ml)",
    schedule: "daily",
    how_to_use: "Coat exposed forearms and backs of hands; wait 2-3 minutes to dry down.",
    done_today: false,
  },
  {
    id: "am_upf_layer",
    slot: "AM",
    order: 5,
    product_name: "UPF 50+ Full-Sleeve Base Top / Sleeves",
    schedule: "daily",
    how_to_use: "Pull on after lotion dries; keep zipped or aligned at the cuffs.",
    done_today: false,
  },
  {
    id: "midday_shield",
    slot: "MIDDAY",
    order: 1,
    product_name: "Transit Shield (UPF 50+ Coverage)",
    schedule: "daily",
    how_to_use: "Keep full-sleeve UPF 50+ coverage on; rinse with water if heavy dust/sweat builds up before reapplying SPF.",
    done_today: false,
  },
  {
    id: "pm_cleanser",
    slot: "PM",
    order: 1,
    product_name: "Re'equil Oil Control Face Wash (150 ml)",
    schedule: "daily",
    how_to_use: "Wash thoroughly to lift dust, sweat, and SPF 60.",
    done_today: false,
  },
  {
    id: "pm_bha",
    slot: "PM",
    order: 2,
    product_name: "Minimalist Salicylic Acid 2% Serum",
    schedule: "MWFSun",
    how_to_use: "Apply a thin layer on dry skin on Mon/Wed/Fri/Sun only; skip on freshly shaved areas.",
    done_today: false,
  },
  {
    id: "pm_moisturizer",
    slot: "PM",
    order: 3,
    product_name: "Minimalist Vitamin B5 10% Moisturizer",
    schedule: "daily",
    how_to_use: "Smooth a pea-sized amount over damp skin to seal hydration.",
    done_today: false,
  },
];

export function isScheduledToday(schedule: Schedule, date = new Date()): boolean {
  if (schedule === "daily") return true;
  const day = date.getDay(); // 0=Sun, 1=Mon, 3=Wed, 5=Fri
  return day === 0 || day === 1 || day === 3 || day === 5;
}

export const SkincareTrackerModule: React.FC = () => {
  const [steps, setSteps] = useState<SkincareStep[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? (JSON.parse(saved) as SkincareStep[]) : DEFAULT_SKINCARE_STEPS;
    } catch {
      return DEFAULT_SKINCARE_STEPS;
    }
  });
  const [openInfoId, setOpenInfoId] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(steps));
    } catch {
      // ignore storage errors
    }
  }, [steps]);

  const activeSteps = useMemo(
    () => steps.filter((s) => isScheduledToday(s.schedule)),
    [steps]
  );

  const completedCount = activeSteps.filter((s) => s.done_today).length;

  const toggleDone = (id: string) => {
    setSteps((prev) =>
      prev.map((s) => (s.id === id ? { ...s, done_today: !s.done_today } : s))
    );
  };

  const resetDay = () => {
    setSteps((prev) => prev.map((s) => ({ ...s, done_today: false })));
  };

  const slots: Slot[] = ["AM", "MIDDAY", "PM"];

  return (
    <section className="space-y-4 rounded-xl border border-neutral-800 bg-neutral-950 p-4 text-neutral-100">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">Bulk Tracker v1.6 — Skin Care</h2>
          <p className="text-xs text-neutral-400">
            {completedCount} / {activeSteps.length} scheduled steps done today
          </p>
        </div>
        <button
          type="button"
          onClick={resetDay}
          className="rounded-lg border border-neutral-700 px-3 py-1 text-xs hover:bg-neutral-800"
        >
          Reset Day
        </button>
      </div>

      {slots.map((slot) => {
        const slotSteps = activeSteps
          .filter((s) => s.slot === slot)
          .sort((a, b) => a.order - b.order);

        return (
          <div key={slot} className="space-y-2">
            <h3 className="text-xs font-semibold tracking-wider text-neutral-400 uppercase">
              {slot}
            </h3>
            <ul className="space-y-1.5">
              {slotSteps.map((step) => (
                <li
                  key={step.id}
                  className="rounded-lg border border-neutral-800 bg-neutral-900/70 p-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => toggleDone(step.id)}
                      className="flex flex-1 items-center gap-2.5 text-left"
                    >
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded border text-xs ${
                          step.done_today
                            ? "border-emerald-500 bg-emerald-500 text-neutral-950"
                            : "border-neutral-600"
                        }`}
                      >
                        {step.done_today ? "✓" : ""}
                      </span>
                      <span
                        className={`text-sm ${
                          step.done_today ? "line-through text-neutral-500" : ""
                        }`}
                      >
                        {step.product_name}
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={`How to use ${step.product_name}`}
                      onClick={() =>
                        setOpenInfoId((cur) => (cur === step.id ? null : step.id))
                      }
                      className="rounded px-2 py-0.5 text-xs text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100"
                    >
                      i
                    </button>
                  </div>
                  {openInfoId === step.id && (
                    <p className="mt-2 border-t border-neutral-800 pt-2 text-xs text-neutral-300">
                      {step.how_to_use}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
};
