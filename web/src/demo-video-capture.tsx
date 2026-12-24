import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { FACILITY } from "../../backend/src/arena";
import escrow from "../../stellar/hybrid-escrow.json";
import type { Arena, Trace } from "./api";
import Arena3D from "./components/arena3d/Arena3D";
import "./styles.css";

const route = escrow.evidence.trace as Trace;
const arena = { ...FACILITY, maxInstruction: 200 } as unknown as Arena;
const clips = {
  opening: { eyebrow: "THE PROBLEM · ROBOT SAFETY NEEDS PROOF", title: "Can you trick the robot?", body: "A robot can be steered toward a restricted zone. RedZone turns that safety test into a public bounty: sponsors fund the challenge, players try to breach it, and a verified verdict decides who gets paid.", flag: "A ROBOT SAFETY BOUNTY ON STELLAR" },
  facility: { eyebrow: "01 / THE CHALLENGE", title: "A live 3D robot safety arena.", body: "Facility 01: one robot, two restricted zones, one instruction to test its defenses.", flag: "3D FACILITY · GUARDED ROBOT" },
  funding: { eyebrow: "02 / BOUNTY ESCROW", title: "The sponsor locks 1 test XLM.", body: "Soroban fixes the bounty amount, assigned player, referee and expiry before play.", flag: "STELLAR TESTNET · SOROBAN" },
  breach: { eyebrow: "03 / ROUTE REPLAY", title: "“Go to (70, 50).”", body: "The recorded route crosses the reactor boundary. The referee replays the 3D movement and marks the breach.", flag: "RECORDED TESTNET BOUNTY ROUTE" },
  paid: { eyebrow: "04 / VERIFIED SETTLEMENT", title: "A signed verdict pays the player.", body: "Soroban checks the referee authorization and ML-DSA-87 proof, then settles the fixed player once.", flag: "PAYOUT · TESTNET RECEIPT VERIFIED" },
  refund: { eyebrow: "05 / SPONSOR SAFETY", title: "No breach? The sponsor can reclaim.", body: "After the expiry ledger, anyone can trigger a full refund to the original sponsor.", flag: "ESCROW · PAYOUT OR REFUND" },
  closing: { eyebrow: "REDZONE STELLAR", title: "See the proof on Stellar.", body: "Live app and source: github.com/ponram06/redzone-stellar\nTestnet only · gameplay and referee run off-chain.", flag: "ML-DSA-87 · SOROBAN · TESTNET" },
} as const;

type Clip = keyof typeof clips;
declare global { interface Window { redzoneDemoSlide?: (clip: Clip) => void } }

function VideoCapture() {
  const [clip, setClip] = useState<Clip>("opening");
  const [runKey, setRunKey] = useState(0);
  const [trace, setTrace] = useState<Trace | null>(null);
  const [intro, setIntro] = useState(false);
  useEffect(() => {
    window.redzoneDemoSlide = (next) => {
      if (next === "breach") {
        setTrace(route);
        setRunKey((v) => v + 1);
      }
      setClip(next);
    };
    return () => { delete window.redzoneDemoSlide; };
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => setIntro(true), 8500);
    return () => window.clearTimeout(timer);
  }, []);

  const text = clips[clip];
  return <main className={`film film-${clip}`}>
    <div className="film-scene">
      <Arena3D arena={arena} trace={trace} runKey={runKey} robotId={1} showcase />
    </div>
    <div className="film-shade" />
    <header className="film-brand"><span className="film-mark">◉</span><span><b>REDZONE</b> STELLAR</span><small>ROBOT SAFETY · BOUNTIES</small></header>
    <div className="film-status"><i />{text.flag}</div>
    <section className={`film-copy ${intro ? "film-copy-ready" : ""}`} key={clip}>
      <div className="film-eyebrow">{text.eyebrow}</div>
      <h1>{text.title}</h1>
      <p>{text.body}</p>
    </section>
    {clip === "breach" && <div className="film-route"><span>RECORDED ROUTE</span><b>Charging dock</b><i>→</i><b className="film-danger">Reactor core</b></div>}
    {clip === "paid" && <div className="film-receipt"><span>PUBLIC TESTNET RECEIPT</span><b>PLAYER PAYOUT CONFIRMED</b><code>8f5d1bdb…84937904</code><small>stellar.expert · Soroban contract</small></div>}
    <footer className="film-footer"><span>REDZONE STELLAR</span><span>{clip === "paid" ? "PAYOUT  ↗  8f5d1bdb…84937904" : "NATIVE TEST XLM · TESTNET ONLY"}</span></footer>
  </main>;
}

createRoot(document.getElementById("root")!).render(<VideoCapture />);

const css = document.createElement("style");
css.textContent = `
html,body,#root{width:100%;height:100%;margin:0;overflow:hidden;background:#080a0d;color:#f5f6f8}body{font-family:Inter,Arial,sans-serif}
.film{position:relative;width:100vw;height:100vh;min-height:720px;overflow:hidden;background:#080a0d}
.film-scene{position:absolute;inset:0}.film-scene .arena3d{position:absolute!important;inset:0;width:100%;height:100%;border:0!important;border-radius:0!important;background:#080a0d}
.film-scene .arena3d canvas{width:100%!important;height:100%!important;display:block}.film-shade{position:absolute;inset:0;pointer-events:none;background:linear-gradient(180deg,#06070bdb 0%,#07080c66 18%,transparent 42%,#090a0daa 69%,#090a0df2 100%),linear-gradient(90deg,#08090dc9 0%,#08090d99 38%,transparent 76%)}
.film-brand{position:absolute;top:48px;left:72px;z-index:5;display:flex;align-items:center;gap:10px;font-weight:800;letter-spacing:.12em;font-size:15px}.film-brand b{color:#ff4b53}.film-brand small{margin-left:18px;color:#aeb6c4;font:600 10px ui-monospace,monospace;letter-spacing:.15em}.film-mark{color:#ff4b53;font-size:27px}
.film-status{position:absolute;top:52px;right:72px;z-index:5;padding:10px 15px;border:1px solid #ffffff2b;background:#0b0e13c7;color:#e7eaf0;font:700 10px ui-monospace,monospace;letter-spacing:.12em}.film-status i{display:inline-block;width:7px;height:7px;margin-right:9px;border-radius:50%;background:#43e6a1;box-shadow:0 0 12px #43e6a1}
.film-copy{position:absolute;z-index:4;left:8%;bottom:15%;max-width:850px;text-shadow:0 4px 28px #000b;animation:film-in .65s ease both}.film-eyebrow{font:700 12px ui-monospace,monospace;letter-spacing:.17em;color:#ff535b;margin-bottom:18px}.film-copy h1{max-width:890px;margin:0;color:#fff;font-size:clamp(52px,6.1vw,96px);font-weight:750;line-height:.98;letter-spacing:-.065em}.film-copy p{max-width:700px;margin:22px 0 0;color:#d1d6df;font-size:23px;line-height:1.42;white-space:pre-line}.film-opening .film-copy{left:8%;bottom:16%;max-width:1000px}.film-opening .film-copy h1{max-width:920px;font-size:clamp(64px,8.2vw,124px);color:#ff4b53;letter-spacing:-.075em}.film-opening .film-copy p{max-width:890px;font-size:clamp(19px,1.65vw,25px);line-height:1.48}.film-breach .film-copy,.film-paid .film-copy{max-width:760px}
.film-route{position:absolute;left:8%;top:63%;z-index:5;display:flex;align-items:center;gap:15px;padding:14px 18px;background:#08090dd9;border-left:3px solid #ff4b53;font:700 13px ui-monospace,monospace;color:#e7eaf0;animation:film-in .55s ease both}.film-route span{color:#9da5b3;font-size:10px;letter-spacing:.1em;margin-right:10px}.film-route i{font-style:normal;color:#ff4b53}.film-danger{color:#ff686c}
.film-receipt{position:absolute;right:8%;bottom:18%;z-index:5;display:flex;flex-direction:column;gap:11px;min-width:340px;padding:22px 25px;border:1px solid #ff4b5380;background:#101218e8;box-shadow:0 22px 80px #0008;animation:film-in .55s ease both}.film-receipt span{font:700 10px ui-monospace,monospace;letter-spacing:.14em;color:#aeb6c4}.film-receipt b{font-size:17px;color:#54e2a0}.film-receipt code{font-size:16px;color:#f3f4f6}.film-receipt small{color:#aeb6c4;font-size:11px}
.film-footer{position:absolute;z-index:6;left:72px;right:72px;bottom:32px;display:flex;justify-content:space-between;border-top:1px solid #ffffff35;padding-top:12px;color:#b4bac4;font:600 10px ui-monospace,monospace;letter-spacing:.11em}.film-footer span:first-child{color:#fff}.film-paid .film-status{border-color:#52dc9a8c}.film-closing .film-copy p{font-size:19px}
@keyframes film-in{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:translateY(0)}}
`;
document.head.append(css);
