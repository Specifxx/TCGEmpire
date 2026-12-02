import { getSealedGroups } from "./sealed-import";
import { newestReleasedSet } from "./constants";
import { pickUsRow, type UsRowPick } from "./us-row";

/**
 * The US buy row's product (lib/us-row.ts): read from the US market's released sealed groups, which cache themselves
 * (two days, busted by every import), so this adds no query and never lowers a page's revalidate. Never throws: a failed
 * read is no row.
 */
export async function getUsRowPick(): Promise<UsRowPick | null> {
  try {
    return pickUsRow(await getSealedGroups("US"), newestReleasedSet()?.code);
  } catch {
    return null;
  }
}
