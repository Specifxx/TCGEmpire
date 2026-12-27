import { dailyProfit } from "@/lib/earnings/daily-profit";
import { ProfitBoard } from "./ProfitBoard";
import { Card, Line, Tile, shortDay, wholeMoney, type EarningsCtx } from "./ui";

// Daily profit (/admin/earnings?view=profit, 2026-12-27, owner): each of the last 30 days' earnings less the average daily
// cost of those 30 days. The sum is lib/earnings/daily-profit.ts.

export function ProfitView({ ctx }: { ctx: EarningsCtx }) {
  const { live, costs, today, display } = ctx;
  const money = wholeMoney(display);
  const p = dailyProfit({ sources: live, costs, today, display });
  const tone = (cents: number) => (cents >= 0 ? "text-up" : "text-rose-400");
  const unread = costs.filter((c) => !c.entry && c.status === "error").map((c) => c.label);

  return (
    <>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3" data-profit-headline="">
        <Tile label="Profit a day" value={money(p.profitPerDay)} tone={tone(p.profitPerDay)}>
          {money(p.earned - p.cost)} over 30 days
        </Tile>
        <Tile label="Last week, a day" value={money(p.settledWeek.profitPerDay)} tone={tone(p.settledWeek.profitPerDay)}>
          {shortDay(p.settledWeek.from)} to {shortDay(p.settledWeek.to)}
        </Tile>
        <Tile label="Average cost a day" value={money(p.costPerDay)}>
          {money(p.cost)} over 30 days
        </Tile>
        <Tile label="Days in profit" value={`${p.inProfit} of ${p.settled}`}>
          Finished days only
        </Tile>
      </div>

      {unread.length > 0 && <p className="mt-3 text-sm text-amber-300">{unread.join(" and ")} costs could not be read, so profit may read high.</p>}

      <ProfitBoard days={p.days} display={display} />

      <Card title="What a day costs" aside="30 days · a day" data-profit-costs="">
        <div className="mt-1 divide-y divide-ink-800">
          {p.costs.map((c) => (
            <Line key={c.key} name={c.label} sub={`${money(c.cents)} over 30 days`} value={money(c.perDay)} />
          ))}
          <Line name="Average cost a day" value={money(p.costPerDay)} strong />
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Every cost dated in the last 30 days counts in full, one-off and yearly bills too, then is shared equally between the 30 days.{" "}
          <a href={`${ctx.href({ view: "setup" })}#costs`} className="underline hover:text-white">
            Add or change a cost
          </a>
        </p>
      </Card>
    </>
  );
}
