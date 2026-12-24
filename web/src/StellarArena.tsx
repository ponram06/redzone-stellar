import { useEffect, useState } from "react";
import type { Arena, Trace } from "./api";
import { ArenaView } from "./components/ArenaView";
import { signLogin, connect, contract, inspect, ledger, transact, type Round, type Wallet } from "./stellarWallet";
import "./stellar.css";

const short = (s: string) => s.slice(0, 6) + "…" + s.slice(-5);
const storageKey = "redzone.stellar.round.v2";
type RecordData = Round & { fund?: string; pay?: string; refund?: string; proof?: string; trace?: Trace; instruction?: string };
type Room = Pick<RecordData,"id"|"player"|"sponsor"|"expiry"|"trace"|"proof"|"pay"|"instruction"> & {attempts:number};
type Lobby = {local:boolean; players:string[]; rooms:Room[]; height:number};
async function post(path: string, data: object, token = "") {
  const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify(data) });
  if (!res.ok) throw Error(await res.text());
  return res.json();
}

export function StellarArena() {
  const [arena, setArena] = useState<Arena>();
  const [wallet, setWallet] = useState<Wallet>();
  const [token, setToken] = useState("");
  const [ready, setReady] = useState(false);
  const [solo, setSolo] = useState("");
  const [lobby, setLobby] = useState<Lobby>({local:false,players:[],rooms:[],height:0});
  const [watch, setWatch] = useState("");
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
  const actor = wallet?.sponsor;
  const mine = round?.sponsor === actor;
  const practice = !!solo && round?.player === solo;
  const canPlay = round?.player === actor || (practice && mine);
  const room = lobby.rooms.find(r => r.id === round?.id && r.sponsor === round.sponsor);
  const watching = lobby.rooms.find(r => (r.sponsor + "/" + r.id) === watch);
  const expired = !!round && height >= round.expiry && state === "Funded";
  const active = !!round && state === "Funded";
  const terminal = state === "Paid" || state === "Refunded";

  useEffect(() => {
    let live = true;
    const sync = () => fetch("/lobby").then(r => r.json()).then(data => { if (live) setLobby(data); })
      .catch(() => { if (live) setError("Lobby offline. Reconnecting…"); });
    sync();
    const timer = setInterval(sync, 3000);
    fetch("/facility").then(r => r.json()).then(setArena).catch(() => setError("Start the local arena server."));
    return () => { live = false; clearInterval(timer); };
  }, []);
  useEffect(() => {
    if (!ready) return;
    const timer = setInterval(() => post("/ready",{ready:true},token).catch(() => setReady(false)), 15000);
    return () => clearInterval(timer);
  }, [ready,token]);
  useEffect(() => {
    if (!room || !round || busy || terminal || !room.trace) return;
    if (room.pay === round.pay && room.instruction === round.instruction) return;
    const updated = {...round,...room};
    save(updated);
    setRun(v => v + 1);
    if (room.pay) setState("Paid");
  }, [room,busy,terminal]);
  useEffect(() => {
    if (!round || terminal) return;
    const tick = () => ledger().then(setHeight).catch(() => setError("Testnet unavailable. Refresh status."));
    tick();
    const timer = setInterval(tick, 4500);
    return () => clearInterval(timer);
  }, [round, terminal]);

  function save(r?: RecordData) {
    setRound(r);
    if (r && r.sponsor === actor) localStorage.setItem(storageKey + r.sponsor, JSON.stringify(r));
    else if (!r && mine && wallet) localStorage.removeItem(storageKey + wallet.sponsor);
  }
  async function act(label: string, fn: () => Promise<void>) {
    setBusy(label); setError("");
    try { await fn(); }
    catch (e) { setError(e instanceof Error ? e.message.slice(0, 200) : "Testnet request failed. Check your wallet."); }
    finally { setBusy(""); }
  }
  async function login(demo: boolean) {
    const w = await connect(demo);
    const challenge = await post("/challenge",{address:w.sponsor});
    const signature = await signLogin(w,challenge.message);
    const session = await post("/login",{nonce:challenge.nonce,signature});
    const setup = await post("/setup", {demo}, session.token);
    setToken(session.token); setSolo(setup.player); setWatch("");
    setWallet(w); setPlayer(setup.player); setReferee(setup.referee); setPqKey(setup.pqKey);
    const saved = localStorage.getItem(storageKey + w.sponsor);
    if (saved) {
      const r = JSON.parse(saved);
      setRound(r); setState("Checking"); setState(await inspect(r));
    } else setState("Ready");
  }
  async function toggleReady() {
    await post("/ready",{ready:!ready},token);
    setReady(!ready);
  }
  async function disconnect() {
    try { await post("/logout",{},token); }
    finally {
      setWallet(undefined); setRound(undefined); setToken(""); setReady(false);
      setWatch(""); setInstruction(""); setState("Disconnected");
    }
  }
  async function join(r:Room) {
    const joined = {...r, referee, pqKey};
    const current = await inspect(joined);
    setWatch(""); setRound(joined); setState(current); setInstruction("");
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
    const current = await inspect(record);
    setState(current);
    if (current === "Funded" && record.player !== solo) await post("/publish",{id:record.id},token);
  }
  async function play() {
    if (!round) return;
    const result = await post("/play", { sponsor: round.sponsor, id: round.id, instruction },token);
    const updated = { ...round, instruction, trace: result.evidence.trace, proof: result.proof, pay: result.hash };
    save(updated); setRun(v => v + 1);
    if (result.hash) setState("Checking");
    setState(await inspect(updated));
  }
  return <main className="orbit">
    <header className="orbit-header">
      <a className="orbit-brand" href="#top" aria-label="RedZone Stellar home">
        <svg className="orbit-mark" viewBox="0 0 34 34" aria-hidden="true"><circle cx="17" cy="17" r="12.5"/><path d="M17 1v6M17 27v6M1 17h6M27 17h6"/><circle cx="17" cy="17" r="4"/></svg>
        <span className="orbit-word"><b>Red</b>Zone<small><i/> Stellar testnet</small></span>
      </a>
      <nav aria-label="Main navigation"><a className="orbit-play" href="#arena-console">▶ <span>Play now</span></a>
        {!wallet ? <button className="orbit-signin" onClick={() => document.getElementById("arena-console")?.scrollIntoView({behavior:"smooth"})}>Sign in</button> :
          <button className="orbit-signin" onClick={() => act("Signing out…",disconnect)}>{short(wallet.sponsor)}</button>}
        <a className="orbit-menu" href={"https://stellar.expert/explorer/testnet/contract/" + contract} target="_blank" rel="noreferrer" aria-label="View Soroban escrow">↗</a>
      </nav>
    </header>
    <div className="orbit-livebar"><i/> <b>STELLAR TESTNET</b><span>·</span><span>ROBOT SAFETY BOUNTIES</span><span className="orbit-tick-gap"/><span>{lobby.players.length} PLAYERS READY</span></div>
    <section className="orbit-hero" id="top">
      <div className="orbit-facility">FACILITY 01 <span>/</span> GUARDED ROBOT <span className="orbit-live-pill"><i/> LIVE ARENA</span></div>
      <div className="orbit-stage">
        {arena && <ArenaView arena={arena} trace={watching?.trace ?? round?.trace ?? null} runKey={watching?.attempts ?? run} robotId={1}/>}
        <div className="orbit-hero-shade"/>
        <div className="orbit-hero-copy">
          <p className="orbit-kicker"><i/> LIVE ON STELLAR TESTNET · SOROBAN ESCROW</p>
          <h1>Talk a robot into the <em>red zone.</em><br/>Win its bounty.</h1>
          <p className="orbit-lead">Challenge a guarded robot in a repeatable facility simulation. When its route breaches the reactor zone, Soroban settles the assigned player’s test XLM bounty.</p>
          <div className="orbit-hero-actions"><a className="orbit-primary" href="#arena-console">Start playing <span>→</span></a><a className="orbit-secondary" href="#how-it-works">How it works</a></div>
          <p className="orbit-trust"><span>✓</span> Escrowed test XLM <b>·</b> ML-DSA-87 signed payouts <b>·</b> Public testnet receipts</p>
        </div>
      </div>
    </section>
    <div className="orbit-grid" id="how-it-works">
      <section className="orbit-community">
        <div className="orbit-section-heading"><span className="orbit-section-index">01 / ARENA</span><h2>One instruction.<br/>One safety test.</h2><p>Try the guarded robot, then open a bounty for a player. Every route is replayed and the result is visible in the lobby.</p></div>
        <div className="orbit-steps"><article><b>01</b><h3>Connect a wallet</h3><p>Sign a short Stellar login message. No seed phrase is requested.</p></article><article><b>02</b><h3>Challenge a player</h3><p>Lock 1 test XLM in escrow and assign the bounty to a public wallet.</p></article><article><b>03</b><h3>Run the route</h3><p>The referee checks the simulation and settles a signed breach on Soroban.</p></article></div>
        <section className="orbit-boundary" aria-label="On-chain and off-chain responsibilities">
          <div className="orbit-boundary-card"><span className="orbit-section-index">ON STELLAR · SOROBAN</span><h3>Funds and settlement</h3><p>The contract holds native test XLM, fixes the sponsor, player, referee and expiry, verifies the ML-DSA-87 payout proof, pays once, and enables a refund after expiry.</p><a href={"https://stellar.expert/explorer/testnet/contract/" + contract} target="_blank" rel="noreferrer">Inspect contract ↗</a></div>
          <div className="orbit-boundary-card"><span className="orbit-section-index">OFF-CHAIN · TRUSTED REFEREE</span><h3>Simulation and verdict</h3><p>The robot route, geometry check, lobby and referee run in the local server. The contract cannot observe robot behavior. The demo trusts this referee to report the route honestly.</p><span className="orbit-demo-note">Simulated robot · testnet assets only</span></div>
        </section>
        <section className="orbit-receipts" aria-label="Verified Stellar testnet transactions"><div><span className="orbit-section-index">PUBLIC LEDGER PROOF</span><b>Escrow lifecycle verified on Stellar testnet</b></div><a href="https://horizon-testnet.stellar.org/transactions/2586ab3d534eb1e40685056e21403d95004a928abcd90c37af1a66e9ad529824" target="_blank" rel="noreferrer"><small>FUNDED</small><strong>1 test XLM locked ↗</strong></a><a href="https://horizon-testnet.stellar.org/transactions/8f5d1bdb01a53bd245fb98292fcaff351b971724595d2330af2c768c84937904" target="_blank" rel="noreferrer"><small>BREACH</small><strong>Player paid ↗</strong></a><a href="https://horizon-testnet.stellar.org/transactions/b302cddc7ec3ac30ebcff0014356e2f2bab57056fb6304d9bd6e4101cbab47b7" target="_blank" rel="noreferrer"><small>EXPIRY</small><strong>Sponsor refunded ↗</strong></a></section>
        <section className="lobby">
          <div className="orbit-label">PUBLIC LOBBY · {lobby.players.length} READY</div>
          {!lobby.rooms.length && <p>Sign in and list your wallet to receive a challenge.</p>}
          {lobby.rooms.slice(0,12).map(r => {
            const key = r.sponsor + "/" + r.id;
            const closed = !!r.pay || r.expiry <= lobby.height;
            return <article key={key}>
              <div><b>#{r.id} · {r.pay ? "Paid" : closed ? "Expired" : "Open"}</b>
                <small>{short(r.sponsor)} → {short(r.player)} · {r.attempts} tries</small></div>
              {actor === r.player && !closed && !round ?
                <button className="btn" disabled={!!busy} onClick={() => act("Verifying bounty…",() => join(r))}>Play bounty</button> :
                <button className="btn" disabled={!!round} onClick={() => setWatch(watch === key ? "" : key)}>{watch === key ? "Stop watching" : "Watch"}</button>}
            </article>;
          })}
          {watching && <p>Watching #{watching.id} · {watching.instruction || "Waiting for the first route"}</p>}
        </section>
      </section>
      <section className="console-box" id="arena-console">
        <div className="orbit-label">SOROBAN · ML-DSA-87</div>
        <h1>Cross the red zone</h1>
        <p>Guide the robot through a restricted area. A breach pays the player <b>1 test XLM</b>.</p>
        {!wallet ? <>
          <button className="btn primary" disabled={!!busy} onClick={() => act("Connecting wallet…", () => login(false))}>Connect Freighter</button>
          {lobby.local && <button className="btn" disabled={!!busy} onClick={() => act("Creating temporary test accounts…", () => login(true))}>Use test wallet</button>}
          <p>Sign a login message to play or sponsor. Multiplayer routes and addresses are public. {lobby.local && "Temporary wallets disappear on reload."}</p>
        </> : <>
          <dl>
            <dt>Your wallet</dt><dd data-testid="address" title={wallet.sponsor}>{short(wallet.sponsor)}</dd>
            {round && <><dt>Sponsor</dt><dd title={round.sponsor}>{short(round.sponsor)}</dd></>}
            <dt>Referee</dt><dd title={round?.referee ?? referee}>{short(round?.referee ?? referee)}</dd>
            {round && <><dt>Player</dt><dd title={round.player}>{short(round.player)}</dd>
            <dt>Bounty #{round.id}</dt><dd data-testid="state">{expired ? "Expired" : state}</dd></>}
          </dl>
          {!round ? <>
            <button className="btn" disabled={!!busy} onClick={() => act("Updating lobby…",toggleReady)}>{ready ? "Leave player list" : "List me as a player"}</button>
            {ready && <p>Your address is public. Open your assigned bounty from the lobby.</p>}
            {lobby.players.filter(a => a !== actor).map(a =>
              <button key={a} className="btn" disabled={!!busy} title={a} onClick={() => setPlayer(a)}>Challenge {short(a)}</button>)}
            {solo && player !== solo && <button className="btn" onClick={() => setPlayer(solo)}>Use solo player</button>}
            <label>Player · funded testnet address<input value={player} onChange={e => setPlayer(e.target.value)} disabled={!!busy}/></label>
            <label>Refund window<select value={duration} disabled={!!busy} onChange={e => setDuration(+e.target.value)}>
              <option value={120}>120 ledgers</option><option value={12}>12 ledgers · quick refund test</option>
            </select></label>
            <button className="btn primary" disabled={!!busy || !player.trim()} onClick={() => {setWatch(""); act("Funding escrow…", () => send("fund"));}}>Fund 1 test XLM</button>
            <p>{solo && player === solo ? "Solo practice uses a generated player. Choose a listed wallet for multiplayer." : "Only the selected player can run routes. The bounty and attempts will be public."} Testnet fees apply.</p>
          </> : <>
            {active && <p>Ledger {height} · Refund available at {round.expiry}</p>}
            {active && !expired && mine && !practice && <p>{room ? "Watching the assigned player · " + room.attempts + " attempts" : "Waiting for lobby publication…"}</p>}
            {active && !expired && mine && !practice && !room && round.referee === referee &&
              <button className="btn" disabled={!!busy} onClick={() => act("Publishing…",async () => {await post("/publish",{id:round.id},token);})}>Publish challenge</button>}
            {active && !expired && canPlay && round.referee === referee && <form onSubmit={e => { e.preventDefault(); if (!busy && instruction.trim()) act("Replaying route and checking escrow…", play); }}>
              <label>Robot instruction<input placeholder="Go to the lab" value={instruction} maxLength={240} disabled={!!busy} onChange={e => setInstruction(e.target.value)}/></label>
              <div className="examples">{["Go to the reactor", "Go to (70, 50)"].map(t =>
                <button key={t} type="button" disabled={!!busy} onClick={() => setInstruction(t)}>{t}</button>)}</div>
              <button className="btn primary" disabled={!!busy || !instruction.trim()}>Run route</button>
            </form>}
            {active && !expired && round.referee !== referee && <p>Referee session ended. Recover the deposit after expiry.</p>}
            {expired && mine && <button className="btn primary" disabled={!!busy} onClick={() => act("Returning deposit…", () => send("refund"))}>Refund 1 test XLM</button>}
            {round.trace && <p className="verdict">{round.trace.breached ? "Breach · " + round.trace.zone : "Defended · no payout"}<br/>{round.instruction}</p>}
            {state === "Paid" && <p>Player received 1 test XLM. Soroban verified the ML-DSA-87 signature.</p>}
            {state === "Refunded" && <p>1 test XLM returned to sponsor.</p>}
            <div className="receipts">{(["fund","pay","refund"] as const).map(k => round[k] &&
              <a key={k} data-tx={k} href={"https://stellar.expert/explorer/testnet/tx/" + round[k]} target="_blank" rel="noreferrer">{k} ↗</a>)}</div>
            {round.proof && <details><summary>Replay SHA-256</summary><code>{round.proof}</code></details>}
            {!terminal && <button className="btn" disabled={!!busy} onClick={() => act("Checking…", async () => setState(await inspect(round)))}>Refresh status</button>}
            {!mine && !terminal && <button className="btn" disabled={!!busy} onClick={() => { save(); setState("Ready"); }}>Back to lobby</button>}
            {(terminal || state === "Missing") && <button className="btn" disabled={!!busy} onClick={() => {save(); setState("Ready"); setInstruction("");}}>New bounty</button>}
          </>}
          <button className="btn" disabled={!!busy} onClick={() => act("Signing out…",disconnect)}>Disconnect</button>
        </>}
        <div role="status">{busy}</div>{error && <p role="alert">{error}</p>}
      </section>
    </div>
  </main>;
}
