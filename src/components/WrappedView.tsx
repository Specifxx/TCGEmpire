"use client";

// COLLECTOR 2026 WRAPPED, the page's moving part (lib/wrapped-card.ts). The picture is drawn here, in the member's browser,
// from the model the server built out of their own binder; it leaves the phone only when they share or save it.
//
// Events (Vercel Analytics + GA4 through trackEvent): wrapped_view {state, from}, wrapped_share {how, persona},
// brag_share {kind: "wrapped", how} (so the December brag-card count includes it), wrapped_save, wrapped_cta {to}.
// Shared links carry utm_medium=brag-card&utm_campaign=wrapped-2026, and `from: "share"` on a view marks a visitor who
// arrived from someone's shared Wrapped: the loop this test is about.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { trackEvent } from "@/lib/analytics";
import { bragLink, saveBlob, shareBrag, whenIdle } from "@/lib/brag-card";
import { prepareWrapped, wrappedText, WRAPPED_CAMPAIGN, WRAPPED_YEAR, type WrappedModel } from "@/lib/wrapped-card";

export type WrappedState = "soon" | "closed" | "guest" | "empty" | "error" | "ready";

export function WrappedView({ state, model, path, binderHref, signInHref }: { state: WrappedState; model: WrappedModel | null; path: string; binderHref: string; signInHref: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const key = useMemo(() => (model ? JSON.stringify(model) : ""), [model]);

  useEffect(() => {
    const from = new URLSearchParams(location.search).get("utm_campaign") === WRAPPED_CAMPAIGN ? "share" : "direct";
    trackEvent("wrapped_view", { state, from, persona: model?.persona.key });
    // once per page view
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!model) return;
    let url: string | null = null;
    let live = true;
    const cancel = whenIdle(() =>
      void prepareWrapped(model).then((b) => {
        if (!live || !b) return;
        url = URL.createObjectURL(b);
        setSrc(url);
      }),
    );
    return () => {
      live = false;
      cancel();
      if (url) URL.revokeObjectURL(url);
    };
    // the model is compared by value
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (state === "soon")
    return (
      <Panel title={`Your ${WRAPPED_YEAR} Wrapped opens on 18 December`}>
        Come back then for your collector year in one picture: what your binder is worth, your top card, your favourite set and the
        packs you opened. In the meantime, keep your binder up to date.
        <Cta href={binderHref}>Open my binder</Cta>
      </Panel>
    );
  if (state === "closed")
    return (
      <Panel title={`${WRAPPED_YEAR} Wrapped has closed`}>
        It ran from 18 December to 5 January. Your binder is still here, with what every card is worth today.
        <Cta href={binderHref}>Open my binder</Cta>
      </Panel>
    );
  if (state === "guest")
    return (
      <Panel title={`See your ${WRAPPED_YEAR} collector Wrapped`}>
        Your year in one picture, ready for your story: what your collection is worth, your top card, your favourite set, the packs
        you opened, and the kind of collector you were. Free, made only from the cards you track, and only you see it until you share it.
        <Cta href={signInHref} onClick={() => trackEvent("wrapped_cta", { to: "signin" })}>
          Sign in to see yours
        </Cta>
      </Panel>
    );
  if (state === "empty")
    return (
      <Panel title="Add a few cards to get your Wrapped">
        Your Wrapped is made from the cards in your binder. Add the ones you own (or scan them) and come back: it updates straight away.
        <Cta href={binderHref} onClick={() => trackEvent("wrapped_cta", { to: "add" })}>
          Add my cards
        </Cta>
      </Panel>
    );
  if (state === "error" || !model)
    return (
      <Panel title="We couldn't read your binder just now">
        Try again in a minute.
        <Cta href={path}>Try again</Cta>
      </Panel>
    );

  const share = async () => {
    const blob = await prepareWrapped(model);
    const how = await shareBrag(blob, wrappedText(model), bragLink(location.origin, path, WRAPPED_CAMPAIGN), `my-${WRAPPED_YEAR}-wrapped`);
    if (how === "cancelled" || how === "failed") return;
    if (how === "saved" || how === "copied") setNote("Picture saved and link copied: post it with the link.");
    trackEvent("wrapped_share", { how, persona: model.persona.key });
    trackEvent("brag_share", { kind: "wrapped", how });
  };
  const save = async () => {
    const blob = await prepareWrapped(model);
    if (!blob) return;
    saveBlob(blob, `my-${WRAPPED_YEAR}-wrapped.jpg`);
    setNote("Saved. Post it to your story, Discord or Reddit.");
    trackEvent("wrapped_save", { persona: model.persona.key });
  };

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start sm:gap-8" data-wrapped>
      <div className="w-full max-w-[340px] shrink-0">
        <div className="aspect-[9/16] w-full overflow-hidden rounded-2xl border border-white/10 bg-slate-900">
          {src ? (
            // A blob URL drawn in this browser: next/image has nothing to optimise.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={src} alt={`My ${WRAPPED_YEAR} collector Wrapped: ${model.persona.name}, ${model.value}`} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full items-center justify-center text-sm opacity-60">Drawing your Wrapped…</div>
          )}
        </div>
      </div>
      <div className="flex w-full flex-col gap-3">
        <p className="text-xs font-bold uppercase tracking-wide opacity-60">This year you were</p>
        <p className="text-3xl font-extrabold">{model.persona.name}</p>
        <p className="opacity-80">{model.persona.line}</p>
        <dl className="mt-1 grid grid-cols-2 gap-2">
          <div className="rounded-lg bg-white/5 p-3">
            <dt className="text-[11px] uppercase opacity-60">{model.valueLabel.replace(/^My /, "Your ")}</dt>
            <dd className="text-lg font-extrabold">{model.value}</dd>
          </div>
          {model.tiles.map((t) => (
            <div key={t.label} className="rounded-lg bg-white/5 p-3">
              <dt className="text-[11px] uppercase opacity-60">{t.label}</dt>
              <dd className={`text-lg font-extrabold ${t.tone === "up" ? "text-emerald-400" : ""}`}>{t.value}</dd>
              {t.sub && <dd className="truncate text-xs opacity-70">{t.sub}</dd>}
            </div>
          ))}
        </dl>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" className="btn-primary" onClick={share}>
            Share my Wrapped
          </button>
          <button type="button" className="btn-ghost" onClick={save}>
            Save the picture
          </button>
        </div>
        {note && <p className="text-sm opacity-80" role="status">{note}</p>}
        <p className="text-xs opacity-60">
          Made in your browser from your own binder at today&apos;s prices. Nobody else sees it unless you share it.
        </p>
      </div>
    </div>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 p-5 sm:p-7">
      <h2 className="text-xl font-extrabold">{title}</h2>
      <div className="mt-2 flex flex-col items-start gap-4 opacity-90">{children}</div>
    </div>
  );
}

function Cta({ href, children, onClick }: { href: string; children: React.ReactNode; onClick?: () => void }) {
  return (
    <Link href={href} prefetch={false} className="btn-primary" onClick={onClick}>
      {children}
    </Link>
  );
}
