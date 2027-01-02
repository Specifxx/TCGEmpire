"use client";

import { rarityInfo } from "@/lib/constants";
import { checklistCsv } from "@/lib/checklist-csv";
import type { SetPriceGuideRow } from "@/lib/set-price-guide";

// The set as a spreadsheet to tick off, made in the browser from the rows the price guide already holds: no request, no database read.
export function ChecklistButton({ setName, rows }: { setName: string; rows: SetPriceGuideRow[] }) {
  const save = () => {
    const cards = [...rows]
      .sort((a, b) => a.collectorNumber.localeCompare(b.collectorNumber, "en", { numeric: true }))
      .map((r) => ({ number: r.collectorNumber, name: r.name, rarity: rarityInfo(r.rarity).label }));
    const url = URL.createObjectURL(new Blob([checklistCsv(cards)], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `riftbound-${setName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-checklist.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <button type="button" onClick={save} className="btn-ghost mt-3 text-sm">
      Download the {setName} checklist
    </button>
  );
}
