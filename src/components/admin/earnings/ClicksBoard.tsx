"use client";

import { useState } from "react";
import type { RangeKey } from "@/lib/earnings/core";
import type { CountBoard } from "@/lib/earnings/traffic";
import { remember } from "./EarningsNav";
import { SplitCard, SplitPicker } from "./SplitCard";
import { NETWORK_GROUPS, SITE_GROUPS, type SplitKey } from "./split";
import { RangeButtons, count, rangeWords } from "./ui";

// The Clicks view's graph (2026-12-22, owner: "when I click on the clicks tab, I want to see a graph there, like a bar
// graph"). By site is our own count of buy buttons pressed; by network is the clicks eBay, TCGplayer and Amazon say
// arrived. They are two counts of the same thing, so they never share a chart.

export function ClicksBoard({ sites, networks, siteLabels, range: startRange, split: startSplit }: { sites: CountBoard<"clicks">; networks: CountBoard<"clicks">; siteLabels: Record<string, string>; range: RangeKey; split: SplitKey }) {
  const [range, setRange] = useState(startRange);
  const [split, setSplit] = useState(startSplit);
  const bySite = split === "site";
  const groups = bySite ? SITE_GROUPS : NETWORK_GROUPS;
  const columns = (bySite ? sites : networks)[range].map((c) => ({ label: c.label, filling: c.filling, split: c.n.clicks }));
  return (
    <>
      <div className="mt-3">
        <RangeButtons
          range={range}
          onPick={(r) => {
            setRange(r);
            remember("range", r);
          }}
        />
      </div>
      <SplitCard
        data-clicks-chart=""
        title={`${bySite ? "Buy clicks" : "Clicks the networks counted"}, ${rangeWords(range, bySite)}`}
        note={bySite ? "Buy buttons pressed on our sites, to any store." : "Clicks with our tag that reached eBay, TCGplayer or Amazon, by their own count."}
        chart="Clicks chart"
        range={range}
        by={bySite ? "site" : "network"}
        columns={columns}
        groups={groups}
        longName={(k) => (bySite ? siteLabels[k] : groups.find((g) => g.key === k)?.label) ?? k}
        show={count}
        empty={bySite ? "No buy clicks read for this range yet." : "No network has counted a click in this range yet."}
        controls={
          <SplitPicker
            options={[
              { key: "site", label: "By site" },
              { key: "source", label: "By network" },
            ]}
            value={split}
            onPick={(k) => {
              setSplit(k);
              remember("split", k);
            }}
          />
        }
        footer={(plain) =>
          plain && (
            <p className="mt-2 text-xs text-slate-400">
              {bySite
                ? "Pale columns are still filling. Visitors who turn analytics off are not counted, so read it as a floor."
                : `Pale columns are still filling: eBay and TCGplayer report up to two days late.${range === "all" || range === "90d" ? " Counting started in late October 2026." : ""}`}
            </p>
          )
        }
      />
    </>
  );
}
