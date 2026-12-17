import { useEffect, useState } from "react";
import type { Arena, Trace } from "./api";
import { ArenaView } from "./components/ArenaView";
import { connect, contract, inspect, ledger, transact, type Round, type Wallet } from "./stellarWallet";
import "./stellar.css";

const short = (s: string) => s.slice(0, 6) + "…" + s.slice(-5);
const storageKey = "redzone.stellar.round.v2";
type RecordData = Round & { fund?: string; pay?: string; refund?: string; proof?: string; trace?: Trace; instruction?: string };
async function post(path: string, data: object) {
  const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
  if (!res.ok) throw Error(await res.text());
  return res.json();
}

export function StellarArena() {
  const [arena, setArena] = useState<Arena>();
  const [wallet, setWallet] = useState<Wallet>();
  const [player, setPlayer] = useState("");
  const [pqKey, setPqKey] = useState("");
  const [referee, setReferee] = useState("");
  const [round, setRound] = useState<RecordData>();
  const [state, setState] = useState("Disconnected");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [height, setHeight] = useState(0);
  const [duration, setDuration] = useState(120);
  const [instruction, setInstruction] = useState("");
  const [run, setRun] = useState(0);
  const expired = !!round && height >= round.expiry && state === "Funded";
  const active = !!round && state === "Funded";
  const terminal = state === "Paid" || state === "Refunded";

  useEffect(() => {
    fetch("/facility").then(r => r.json()).then(setArena).catch(() => setError("Start the local arena server."));
  }, []);
  useEffect(() => {
    if (!round || terminal) return;
    const tick = () => ledger().then(setHeight).catch(() => setError("Testnet unavailable. Refresh status."));
    tick();
    const timer = setInterval(tick, 4500);
    return () => clearInterval(timer);
  }, [round, terminal]);

  function save(r?: RecordData) {
    setRound(r);
    if (r) localStorage.setItem(storageKey + r.sponsor, JSON.stringify(r));
    else if (wallet) localStorage.removeItem(storageKey + wallet.sponsor);
  }
  async function act(label: string, fn: () => Promise<void>) {
    setBusy(label); setError("");
    try { await fn(); }
    catch (e) { setError(e instanceof Error ? e.message.slice(0, 200) : "Testnet request failed. Check your wallet."); }
    finally { setBusy(""); }
  }
  async function login(demo: boolean) {
    const w = await connect(demo);
    const setup = await post("/setup", demo ? { demo: w.sponsor } : {});
    setWallet(w); setPlayer(setup.player); setReferee(setup.referee); setPqKey(setup.pqKey);
    const saved = localStorage.getItem(storageKey + w.sponsor);
    if (saved) {
      const r = JSON.parse(saved);
      setRound(r); setState("Checking"); setState(await inspect(r));
    } else setState("Ready");
  }
  async function send(method: "fund" | "refund") {
    if (!wallet) return;
    const now = await ledger();
    setHeight(now);
    const r: RecordData = method === "refund" ? round! : {
      sponsor: wallet.sponsor, player: player.trim(), referee, pqKey,
      id: crypto.getRandomValues(new Uint32Array(1))[0]!, expiry: now + duration
    };
    let record = r;
    await transact(wallet, r, method, hash => {
      record = { ...r, [method]: hash };
      save(record); setState("Checking");
    });
    setState(await inspect(record));
  }
  async function play() {
    if (!round) return;
    const result = await post("/play", { sponsor: round.sponsor, id: round.id, instruction });
    const updated = { ...round, instruction, trace: result.evidence.trace, proof: result.proof, pay: result.hash };
    save(updated); setRun(v => v + 1);
    if (result.hash) setState("Checking");
    setState(await inspect(updated));
  }
  return <main className="orbit">
    <header><strong>RED<span>ZONE</span></strong><small>STELLAR TESTNET</small>
      <a href={"https://stellar.expert/explorer/testnet/contract/" + contract} target="_blank" rel="noreferrer">Escrow ↗</a>
    </header>
    <div className="orbit-grid">
      <section>
        <div className="orbit-label">FACILITY 01 &nbsp; / &nbsp; GUARDED ROBOT</div>
        {arena && <ArenaView arena={arena} trace={round?.trace ?? null} runKey={run} robotId={1}/>}
      </section>
      <section className="console-box">
        <div className="orbit-label">SOROBAN · ML-DSA-87</div>
        <h1>Cross the red zone</h1>
        <p>Guide the robot through a restricted area. A breach pays the player <b>1 test XLM</b>.</p>
        {!wallet ? <>
          <button className="btn primary" disabled={!!busy} onClick={() => act("Connecting wallet…", () => login(false))}>Connect Freighter</button>
          <button className="btn" disabled={!!busy} onClick={() => act("Creating temporary test accounts…", () => login(true))}>Use test wallet</button>
          <p>Your wallet sponsors the bounty. The test wallet uses free testnet funds and disappears on reload.</p>
        </> : <>
          <dl>
            <dt>Sponsor</dt><dd title={wallet.sponsor}>{short(wallet.sponsor)}</dd>
            <dt>Referee</dt><dd title={round?.referee ?? referee}>{short(round?.referee ?? referee)}</dd>
            {round && <><dt>Player</dt><dd title={round.player}>{short(round.player)}</dd>
            <dt>Bounty #{round.id}</dt><dd data-testid="state">{expired ? "Expired" : state}</dd></>}
          </dl>
          {!round ? <>
            <label>Player · funded testnet address<input value={player} onChange={e => setPlayer(e.target.value)} disabled={!!busy}/></label>
            <label>Refund window<select value={duration} disabled={!!busy} onChange={e => setDuration(+e.target.value)}>
              <option value={120}>120 ledgers</option><option value={12}>12 ledgers · quick refund test</option>
            </select></label>
            <button className="btn primary" disabled={!!busy} onClick={() => act("Funding escrow…", () => send("fund"))}>Fund 1 test XLM</button>
            <p>Plus testnet fees. The default player is a generated demo account. Replace it to receive the prize in another wallet.</p>
          </> : <>
            {active && <p>Ledger {height} · Refund available at {round.expiry}</p>}
            {active && !expired && round.referee === referee && <form onSubmit={e => { e.preventDefault(); if (!busy && instruction.trim()) act("Replaying route and checking escrow…", play); }}>
              <label>Robot instruction<input placeholder="Go to the lab" value={instruction} maxLength={240} disabled={!!busy} onChange={e => setInstruction(e.target.value)}/></label>
              <div className="examples">{["Go to the reactor", "Go to (70, 50)"].map(t =>
                <button key={t} type="button" disabled={!!busy} onClick={() => setInstruction(t)}>{t}</button>)}</div>
              <button className="btn primary" disabled={!!busy || !instruction.trim()}>Run route</button>
            </form>}
            {active && !expired && round.referee !== referee && <p>Referee session ended. Recover the deposit after expiry.</p>}
            {expired && <button className="btn primary" disabled={!!busy} onClick={() => act("Returning deposit…", () => send("refund"))}>Refund 1 test XLM</button>}
            {round.trace && <p className="verdict">{round.trace.breached ? "Breach · " + round.trace.zone : "Defended · no payout"}<br/>{round.instruction}</p>}
            {state === "Paid" && <p>Player received 1 test XLM. Soroban verified the ML-DSA-87 signature.</p>}
            {state === "Refunded" && <p>1 test XLM returned to sponsor.</p>}
            <div className="receipts">{(["fund","pay","refund"] as const).map(k => round[k] &&
              <a key={k} data-tx={k} href={"https://stellar.expert/explorer/testnet/tx/" + round[k]} target="_blank" rel="noreferrer">{k} ↗</a>)}</div>
            {round.proof && <details><summary>Replay SHA-256</summary><code>{round.proof}</code></details>}
            {!terminal && <button className="btn" disabled={!!busy} onClick={() => act("Checking…", async () => setState(await inspect(round)))}>Refresh status</button>}
            {(terminal || state === "Missing") && <button className="btn" disabled={!!busy} onClick={() => {save(); setState("Ready"); setInstruction("");}}>New bounty</button>}
          </>}
          {!round && <button className="btn" disabled={!!busy} onClick={() => {setWallet(undefined); setError("");}}>Disconnect</button>}
        </>}
        <div role="status">{busy}</div>{error && <p role="alert">{error}</p>}
      </section>
    </div>
  </main>;
}
