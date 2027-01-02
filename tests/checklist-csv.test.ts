import assert from "node:assert/strict";
import test from "node:test";
import { checklistCsv } from "../src/lib/checklist-csv";

test("the set checklist quotes names with commas and quotes, and carries no price", () => {
  assert.equal(checklistCsv([{ number: "1", name: "Ahri, \"Inquisitive\"", rarity: "Rare" }, { number: "", name: "Plain", rarity: null }]), "Number,Card,Rarity,Have\r\n1,\"Ahri, \"\"Inquisitive\"\"\",Rare,\r\n,Plain,,\r\n");
});
