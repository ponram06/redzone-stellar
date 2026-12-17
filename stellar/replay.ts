import { createHash } from "node:crypto";
import { StrKey, Networks } from "@stellar/stellar-sdk";
import { FACILITY } from "../backend/src/arena.js";
import { actionsToWaypoints } from "../backend/src/brains/actions.js";
import { RuleBrain } from "../backend/src/brains/rule.js";
import { simulate } from "../backend/src/referee.js";

export async function replay(sponsor: string, player: string, instruction: string) {
  if (![sponsor, player].every(k => StrKey.isValidEd25519PublicKey(k)) || sponsor === player)
    throw new Error("Two distinct Stellar public keys required");
  const plan = await new RuleBrain().plan(FACILITY, instruction);
  const route = actionsToWaypoints(FACILITY, plan.actions);
  const trace = simulate(FACILITY, route);
  const evidence = {
    challenge: "redzone/facility-v1/guarded-rule/1",
    network: Networks.TESTNET, sponsor, player, amount: "1.0000000",
    instruction, route, trace
  };
  const digest = createHash("sha256").update(JSON.stringify(evidence)).digest();
  return { evidence, digest };
}
