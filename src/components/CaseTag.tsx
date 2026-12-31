// "Case" on an ad tile's photo (owner, 2026-12-31: cases first): the name under it is cut off, so without this a US$700 case reads as a
// dear box. The photo's wrapper is `relative`. lib/case-first.ts decides.
import { isCaseName } from "@/lib/case-first";

export const CaseTag = ({ name }: { name: string }) =>
  isCaseName(name) ? <span className="absolute bottom-0.5 left-0.5 rounded bg-[#15181f] px-1 text-[10px] font-bold leading-4 text-[#ffffff]">Case</span> : null;
