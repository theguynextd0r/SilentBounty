import { useCallback, useEffect, useRef, useState } from 'react';
import { isAddress, keccak256, toHex, type Address, type Hex } from 'viem';

import { connectWallet, loadPrograms, loadReports, readBounty, readToken, send, type Program, type Report, type Wallet } from './lib/chain';
import {
  BOUNTY,
  ATTACKS,
  CLAIM_TX,
  EXPLORER,
  FAIL_CLOSED,
  GITHUB,
  PROOF_RUN,
  SEVERITIES,
  SILENCE,
  STATUS,
  TOKEN,
  fmtUsd,
  short,
  toUnits,
} from './lib/config';
import { decrypt, encrypt, warmUp } from './lib/zama';

type Tab = 'home' | 'company' | 'researcher' | 'live' | 'proof';
type Stage = (s: string) => void;
type Busy = string | null;

const txLink = (h: string) => `${EXPLORER}/tx/${h}`;
const addrLink = (a: string) => `${EXPLORER}/address/${a}`;

export default function App() {
  const [tab, setTab] = useState<Tab>('home');
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [log, setLog] = useState<{ text: string; tx?: string; error?: boolean }[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [windowSec, setWindowSec] = useState<number>(0);
  const [reports, setReports] = useState<Report[]>([]);

  const note = (text: string, tx?: string, error?: boolean) => setLog((l) => [{ text, tx, error }, ...l].slice(0, 12));

  const refresh = useCallback(async () => {
    try {
      const [p, r] = await Promise.all([loadPrograms(), loadReports()]);
      setPrograms(p);
      setReports(r);
      setWindowSec(Number(await readBounty('responseWindow')));
    } catch (e) {
      note(`Could not read the contract: ${msg(e)}`, undefined, true);
    }
  }, []);

  useEffect(() => {
    void refresh();
    void warmUp();
  }, [refresh]);

  /** Run one user action with a busy label; errors go to the activity log. */
  const running = useRef(false);
  const act = async (label: string, fn: (stage: Stage) => Promise<string | void>) => {
    // One action at a time: a double click must not send the same transaction twice.
    if (running.current) return;
    running.current = true;
    setBusy(label);
    try {
      const tx = await fn((s) => setBusy(`${label} · ${s}`));
      note(`${label}: done`, tx ?? undefined);
      await refresh();
    } catch (e) {
      note(`${label}: ${msg(e)}`, undefined, true);
    } finally {
      running.current = false;
      setBusy(null);
    }
  };

  const connect = () =>
    act('Connect wallet', async () => {
      setWallet(await connectWallet());
    });

  return (
    <div className="app">
      <header className="top">
        <button className="brand" onClick={() => setTab('home')}>
          <img className="logo" src="/logo.svg" alt="" /> SilentBounty
        </button>
        <nav>
          {(['home', 'company', 'researcher', 'live', 'proof'] as Tab[]).map((t) => (
            <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
              {t === 'home' ? 'Overview' : t === 'proof' ? 'Proof' : t === 'live' ? 'Live chain' : `I'm a ${t}`}
            </button>
          ))}
        </nav>
        {wallet ? (
          <a className="wallet" href={addrLink(wallet.address)} target="_blank" rel="noreferrer">
            ● {short(wallet.address)}
          </a>
        ) : (
          <button className="primary" onClick={connect} disabled={!!busy}>
            Connect wallet
          </button>
        )}
      </header>

      {busy && (
        <div className="busy">
          <span className="spin" /> {busy}…
        </div>
      )}

      <main>
        {tab === 'home' && <Home go={setTab} />}
        {tab === 'proof' && <Proof />}
        {tab === 'live' && <Live programs={programs} reports={reports} refresh={refresh} />}
        {tab === 'company' && (
          <Company wallet={wallet} programs={programs} reports={reports} busy={!!busy} act={act} connect={connect} />
        )}
        {tab === 'researcher' && (
          <Researcher
            wallet={wallet}
            programs={programs}
            reports={reports}
            busy={!!busy}
            act={act}
            connect={connect}
            windowSec={windowSec}
          />
        )}
      </main>

      {log.length > 0 && (
        <aside className="log">
          <h4>Activity</h4>
          {log.map((l, i) => (
            <div key={i} className={l.error ? 'err' : ''}>
              {l.text}{' '}
              {l.tx && (
                <a href={txLink(l.tx)} target="_blank" rel="noreferrer">
                  view tx ↗
                </a>
              )}
            </div>
          ))}
        </aside>
      )}

      <footer>
        Testnet demo on BNB Smart Chain testnet with Zama FHE · Contracts{' '}
        <a href={addrLink(BOUNTY)} target="_blank" rel="noreferrer">
          SilentBounty
        </a>{' '}
        ·{' '}
        <a href={addrLink(TOKEN)} target="_blank" rel="noreferrer">
          cTUSD
        </a>{' '}
        ·{' '}
        <a href={GITHUB} target="_blank" rel="noreferrer">
          Code
        </a>
      </footer>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------- Home

function Home({ go }: { go: (t: Tab) => void }) {
  return (
    <>
      <section className="hero">
        <p className="kicker">Confidential bug bounties · Zama FHE on BNB Chain</p>
        <h1>
          Pay the hacker who saved you.
          <br />
          <span>Without telling attackers what they found.</span>
        </h1>
        <p className="lead">
          SilentBounty locks bounty money up front so companies can't skip paying, and keeps every amount encrypted on
          chain: the reward table, the pool, the severity and the payout.
        </p>
        <div className="row">
          <button className="primary big" onClick={() => go('company')}>
            Try it as a company →
          </button>
          <button className="ghost big" onClick={() => go('researcher')}>
            Try it as a researcher →
          </button>
        </div>
      </section>

      <section className="grid2">
        <div className="card problem">
          <h3>The problem</h3>
          <ol>
            <li>
              <b>Bounties go unpaid.</b> A researcher reports a bug, and the company can simply refuse to pay. Nothing
              guarantees the money exists.
            </li>
            <li>
              <b>Public payouts leak.</b> When a bounty is paid on a public chain, anyone sees the amount. A large payout
              signals a serious bug, sometimes before every user has upgraded.
            </li>
          </ol>
        </div>
        <div className="card">
          <h3>How SilentBounty works</h3>
          <ol className="steps">
            <li>Company sets an <b>encrypted</b> reward table and <b>locks</b> an encrypted deposit.</li>
            <li>Researcher submits a report <b>by hash</b>; the report itself is sent privately.</li>
            <li>Company accepts with an <b>encrypted severity</b>; the contract reserves the matching reward.</li>
            <li>Researcher privately reads the reward and <b>confirms by claiming</b> it.</li>
            <li>Researcher can <b>share one reward</b> with one address, such as an accountant.</li>
            <li>
              <b>Silence pays:</b> if the company doesn't answer in time, the researcher claims the Low reward
              themselves.
            </li>
          </ol>
        </div>
      </section>

      <section className="card">
        <h3>What an observer sees</h3>
        <div className="compare">
          <div className="side bad">
            <div className="tag">Typical public payout (illustrative)</div>
            <pre>{`Transfer
  from:   0xProjectTreasury
  to:     0xResearcher
  amount: 50,000 USDC   ← visible to everyone`}</pre>
            <p>Anyone can infer: "a critical bug was just paid out."</p>
          </div>
          <div className="side good">
            <div className="tag">SilentBounty claim (real, BSC testnet)</div>
            <pre>{`ConfidentialTransfer
  from:   SilentBounty
  to:     0xResearcher
  amount: <encrypted handle, 32 bytes>`}</pre>
            <p>
              Only the researcher (and whoever they choose) can decrypt it.{' '}
              <a href={txLink(CLAIM_TX)} target="_blank" rel="noreferrer">
                See the real transaction ↗
              </a>
            </p>
          </div>
        </div>
      </section>

      <section className="card">
        <h3>What is private, and who can decrypt it</h3>
        <table>
          <thead>
            <tr>
              <th>Data</th>
              <th>Who can see it</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>Reward table per severity</td><td>Company only</td></tr>
            <tr><td>Pool balance</td><td>Company only</td></tr>
            <tr><td>Severity assigned to a report</td><td>Company (it encrypts it); never readable on chain</td></tr>
            <tr><td>Reward for a report</td><td>Company, that researcher, and anyone the researcher shares it with</td></tr>
            <tr><td>Token balances and transfer amounts</td><td>Each holder only</td></tr>
            <tr className="pub"><td>Addresses, program name, report hash, status, timestamps</td><td>Public</td></tr>
          </tbody>
        </table>
        <h4>Safety rules (fail closed)</h4>
        <ul>
          <li>A reward larger than the pool becomes 0 instead of overdrawing. Nothing reverts, so nothing leaks.</li>
          <li>Money reaches a researcher only when the researcher calls claim themselves.</li>
          <li>The company cannot withdraw while any report is open, and only after a public notice period.</li>
        </ul>
      </section>

      <section className="card howto">
        <h3>Judges: try it in 2 minutes</h3>
        <ol>
          <li>
            Install Rabby or MetaMask with a little test BNB for gas (
            <a href="https://www.bnbchain.org/en/testnet-faucet" target="_blank" rel="noreferrer">
              faucet
            </a>
            ). <b>One wallet is enough:</b> it can play both the company and the researcher.
          </li>
          <li>
            <b>I'm a company</b> → Connect → <i>Get 10,000 test cUSD</i> → <i>Create program</i>.
          </li>
          <li>
            <b>I'm a researcher</b> (same or second account) → pick the program → <i>Submit report</i>.
          </li>
          <li>Back as company → accept with a severity. As researcher → <i>Reveal my reward</i> → <i>Claim</i>.</li>
        </ol>
        <p>
          No wallet? Open <button className="link" onClick={() => go('live')}>Live chain</button> to see exactly what
          the public can read from the contract right now, or the{' '}
          <button className="link" onClick={() => go('proof')}>recorded runs</button> with every transaction.
        </p>
      </section>
    </>
  );
}

// --------------------------------------------------------------------------------------------- Proof

function Proof() {
  return (
    <>
      <section className="card">
        <h3>
          Unauthorised attempts on the live contract: <span className="secret">{ATTACKS.length}/{ATTACKS.length} blocked</span>
        </h3>
        <p>
          Recorded by <code>scripts/attacks.ts</code>. Contract calls were simulated against the deployed contract;
          decryption attempts went to Zama's relayer. An attempt only counts as blocked when it fails for the expected
          reason.
        </p>
        <table>
          <thead>
            <tr>
              <th>Attempt</th>
              <th>Refused with</th>
            </tr>
          </thead>
          <tbody>
            {ATTACKS.map(([a, why]) => (
              <tr key={a}>
                <td>{a}</td>
                <td className="mono">{why}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="grid2">
        <div className="card">
          <h3>Silence pays, live</h3>
          <p>
            The company never answered a report. Claiming early was refused. After the 5-minute testnet window the
            researcher claimed the Low tier, {SILENCE.paid}, without any company action.
          </p>
          <p className="mono">
            <a href={txLink(SILENCE.submitTx)} target="_blank" rel="noreferrer">report ↗</a> ·{' '}
            <a href={txLink(SILENCE.claimTx)} target="_blank" rel="noreferrer">claim ↗</a> · gas {SILENCE.gas.toLocaleString()}
          </p>
        </div>
        <div className="card">
          <h3>Fail closed, live</h3>
          <p>
            With an empty company wallet, a 10,000 deposit locked 0 and an accepted HIGH report paid 0. Nothing
            reverted, so nothing about the balance leaked.
          </p>
          <p className="mono">
            <a href={txLink(FAIL_CLOSED.createTx)} target="_blank" rel="noreferrer">create ↗</a> ·{' '}
            <a href={txLink(FAIL_CLOSED.acceptTx)} target="_blank" rel="noreferrer">accept ↗</a>
          </p>
        </div>
      </section>
      <ProofRun />
    </>
  );
}

function ProofRun() {
  return (
    <section className="card">
      <h3>Full flow, timed</h3>
      <p>
        Recorded by <code>scripts/demo-flow.ts</code> on the current contract (Jan 2, 2027): two wallets, the full flow, every step checked.
        Times include Zama's encryption and relayer round trips.
      </p>
      <table>
        <thead>
          <tr>
            <th>Step</th>
            <th>Time</th>
            <th>Gas</th>
            <th>Proof</th>
          </tr>
        </thead>
        <tbody>
          {PROOF_RUN.map((p) => (
            <tr key={p.step}>
              <td>{p.step}</td>
              <td>{(p.ms / 1000).toFixed(1)} s</td>
              <td>{'gas' in p ? p.gas.toLocaleString() : '–'}</td>
              <td>
                {'tx' in p ? (
                  <a href={txLink(p.tx)} target="_blank" rel="noreferrer">
                    {short(p.tx)} ↗
                  </a>
                ) : (
                  p.note
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted">
        Local test suite: 20 tests passing (full flow, fail-closed cases, silence pays, access control and privacy).
      </p>
    </section>
  );
}

// ------------------------------------------------------------------------------------------- Company

type RoleProps = {
  wallet: Wallet | null;
  programs: Program[];
  reports: Report[];
  busy: boolean;
  act: (label: string, fn: (stage: Stage) => Promise<string | void>) => Promise<void>;
  connect: () => Promise<void>;
};

function NeedWallet({ connect, who }: { connect: () => Promise<void>; who: string }) {
  return (
    <section className="card center">
      <h3>Connect a wallet to act as the {who}</h3>
      <p>
        Use BSC testnet with a little test BNB for gas. One wallet can play both roles. No wallet? See the Live chain
        tab.
      </p>
      <button className="primary big" onClick={() => void connect()}>
        Connect wallet
      </button>
    </section>
  );
}

function Balance({ wallet, busy, act }: Pick<RoleProps, 'busy' | 'act'> & { wallet: Wallet }) {
  const [bal, setBal] = useState<string | null>(null);
  return (
    <div className="row">
      <button
        className="ghost"
        disabled={busy}
        onClick={() =>
          void act('Reveal my cUSD balance', async (stage) => {
            const h = (await readToken('confidentialBalanceOf', [wallet.address])) as Hex;
            setBal(fmtUsd(await decrypt(h, TOKEN, wallet, stage)));
          })
        }
      >
        Reveal my cUSD balance
      </button>
      {bal !== null && <span className="secret">{bal} cTUSD</span>}
    </div>
  );
}

function Company({ wallet, programs, reports, busy, act, connect }: RoleProps) {
  const [name, setName] = useState('My Wallet App');
  const [tiers, setTiers] = useState(['100', '500', '2000', '10000']);
  const [deposit, setDeposit] = useState('10000');
  const [revealed, setRevealed] = useState<Record<string, string>>({});
  const [sev, setSev] = useState<Record<string, number>>({});

  if (!wallet) return <NeedWallet connect={connect} who="company" />;
  const mine = programs.filter((p) => p.company.toLowerCase() === wallet.address.toLowerCase());
  const mineIds = new Set(mine.map((p) => p.id));
  const inbox = reports.filter((r) => mineIds.has(r.programId));

  const create = () =>
    act('Create program', async (stage) => {
      const until = Math.floor(Date.now() / 1000) + 86_400;
      stage('1/3 approve SilentBounty in your wallet');
      await send(wallet, 'token', 'setOperator', [BOUNTY, until]);
      stage('2/3 encrypting 5 values in your browser');
      const enc = await encrypt(
        [...tiers, deposit].map((v) => ({ type: 'euint64' as const, value: toUnits(v) })),
        BOUNTY,
        wallet.address,
      );
      stage('3/3 confirm in your wallet, then wait for the block');
      return send(wallet, 'bounty', 'createProgram', [name, ...enc.handles, enc.inputProof]);
    });

  return (
    <>
      <section className="card">
        <h3>1 · Get test money</h3>
        <p>Claim 10,000 confidential test dollars (cTUSD). Your balance is encrypted; only you can reveal it.</p>
        <div className="row">
          <button className="primary" disabled={busy} onClick={() => void act('Get 10,000 test cUSD', () => send(wallet, 'token', 'faucet', []))}>
            Get 10,000 test cUSD
          </button>
        </div>
        <Balance wallet={wallet} busy={busy} act={act} />
      </section>

      <section className="card">
        <h3>2 · Create a bounty program</h3>
        <p>The reward table and the deposit are encrypted in your browser before they leave it.</p>
        <label>
          Program name (public)
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="tiers">
          {SEVERITIES.map((s, i) => (
            <label key={s}>
              {s} reward 🔒
              <input
                inputMode="decimal"
                value={tiers[i]}
                onChange={(e) => setTiers((t) => t.map((x, j) => (j === i ? e.target.value : x)))}
              />
            </label>
          ))}
          <label>
            Deposit to lock 🔒
            <input inputMode="decimal" value={deposit} onChange={(e) => setDeposit(e.target.value)} />
          </label>
        </div>
        <p className="muted">
          If you deposit more than you hold, the contract locks 0 (fail closed) instead of reverting, so your balance
          never leaks.
        </p>
        <button className="primary" disabled={busy || !name} onClick={() => void create()}>
          Encrypt & create program
        </button>
      </section>

      <section className="card">
        <h3>3 · Your programs</h3>
        {mine.length === 0 && <p className="muted">No programs yet.</p>}
        {mine.map((p) => (
          <div key={String(p.id)} className="item">
            <div>
              <b>#{String(p.id)} {p.name}</b> · {p.active ? 'active' : 'closing'} · {p.openReports} open report(s)
            </div>
            <div className="row">
              <button
                className="ghost"
                disabled={busy}
                onClick={() =>
                  void act('Reveal pool', async (stage) => {
                    const [pool] = (await readBounty('getProgramSecrets', [p.id])) as Hex[];
                    const v = await decrypt(pool, BOUNTY, wallet, stage);
                    setRevealed((r) => ({ ...r, [`pool${p.id}`]: fmtUsd(v) }));
                  })
                }
              >
                Reveal pool
              </button>
              {revealed[`pool${p.id}`] && <span className="secret">{revealed[`pool${p.id}`]} cTUSD left</span>}
              {p.active && (
                <button className="ghost" disabled={busy} onClick={() => void act('Close program', () => send(wallet, 'bounty', 'closeProgram', [p.id]))}>
                  Close program
                </button>
              )}
              {!p.active && (
                <button className="ghost" disabled={busy} onClick={() => void act('Withdraw remaining pool', () => send(wallet, 'bounty', 'withdraw', [p.id]))}>
                  Withdraw rest
                </button>
              )}
            </div>
          </div>
        ))}
      </section>

      <section className="card">
        <h3>4 · Reports inbox</h3>
        {inbox.length === 0 && <p className="muted">No reports on your programs yet.</p>}
        {inbox.map((r) => (
          <div key={String(r.id)} className="item">
            <div>
              <b>Report #{String(r.id)}</b> on program #{String(r.programId)} from{' '}
              <a href={addrLink(r.researcher)} target="_blank" rel="noreferrer">
                {short(r.researcher)}
              </a>{' '}
              · <span className={`st st${r.status}`}>{STATUS[r.status]}</span>
              <div className="mono">hash {short(r.reportHash)}</div>
            </div>
            {r.status === 1 && (
              <div className="row">
                <select value={sev[String(r.id)] ?? 2} onChange={(e) => setSev((s) => ({ ...s, [String(r.id)]: Number(e.target.value) }))}>
                  {SEVERITIES.map((s, i) => (
                    <option key={s} value={i}>
                      {s}
                    </option>
                  ))}
                </select>
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() =>
                    void act('Accept report (encrypted severity)', async (stage) => {
                      stage('1/2 encrypting the severity in your browser');
                      const enc = await encrypt([{ type: 'euint8', value: sev[String(r.id)] ?? 2 }], BOUNTY, wallet.address);
                      stage('2/2 confirm in your wallet, then wait for the block');
                      return send(wallet, 'bounty', 'acceptReport', [r.id, enc.handles[0], enc.inputProof]);
                    })
                  }
                >
                  Accept 🔒
                </button>
                <button
                  className="ghost"
                  disabled={busy}
                  onClick={() => void act('Reject report', () => send(wallet, 'bounty', 'rejectReport', [r.id, keccak256(toHex('out of scope'))]))}
                >
                  Reject
                </button>
              </div>
            )}
          </div>
        ))}
      </section>
    </>
  );
}

// ---------------------------------------------------------------------------------------- Researcher

function Researcher({ wallet, programs, reports, busy, act, connect, windowSec }: RoleProps & { windowSec: number }) {
  const active = programs.filter((p) => p.active);
  const [pid, setPid] = useState<string>('');
  const [text, setText] = useState('Reentrancy in withdraw() lets an attacker drain the vault. PoC attached.');
  const [rewards, setRewards] = useState<Record<string, string>>({});
  const [viewer, setViewer] = useState<Record<string, string>>({});

  if (!wallet) return <NeedWallet connect={connect} who="researcher" />;
  const mine = reports.filter((r) => r.researcher.toLowerCase() === wallet.address.toLowerCase());
  const chosen = pid || (active[0] ? String(active[0].id) : '');
  const hash = keccak256(toHex(text));
  const duplicate = reports.some((r) => String(r.programId) === chosen && r.reportHash === hash);

  return (
    <>
      <section className="card">
        <h3>1 · Submit a report</h3>
        <label>
          Program
          <select value={chosen} onChange={(e) => setPid(e.target.value)}>
            {active.length === 0 && <option value="">No active programs yet</option>}
            {active.map((p) => (
              <option key={String(p.id)} value={String(p.id)}>
                #{String(p.id)} {p.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Your report (stays in your browser; only its hash goes on chain)
          <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <div className="mono">hash {hash}</div>
        <button
          className="primary"
          disabled={busy || chosen === '' || !text || duplicate}
          onClick={() => void act('Submit report', () => send(wallet, 'bounty', 'submitReport', [BigInt(chosen), hash]))}
        >
          Submit report hash
        </button>
        {duplicate && <p className="warn">This exact report is already submitted to this program.</p>}
        <p className="muted">Send the full report to the company privately. The hash proves what you sent and when.</p>
      </section>

      <section className="card">
        <h3>2 · Your reports</h3>
        {mine.length === 0 && <p className="muted">No reports yet.</p>}
        {mine.map((r) => {
          const k = String(r.id);
          return (
            <div key={k} className="item">
              <div>
                <b>Report #{k}</b> on program #{String(r.programId)} · <span className={`st st${r.status}`}>{STATUS[r.status]}</span>
              </div>
              {r.status === 1 && <SilencePays r={r} windowSec={windowSec} busy={busy} act={act} wallet={wallet} />}
              {(r.status === 2 || r.status === 4) && (
                <div className="row">
                  <button
                    className="ghost"
                    disabled={busy}
                    onClick={() =>
                      void act('Reveal my reward', async (stage) => {
                        const v = await decrypt(r.reward as Hex, BOUNTY, wallet, stage);
                        setRewards((x) => ({ ...x, [k]: fmtUsd(v) }));
                      })
                    }
                  >
                    Reveal my reward 🔓
                  </button>
                  {rewards[k] && <span className="secret">{rewards[k]} cTUSD</span>}
                  {r.status === 2 && (
                    <button className="primary" disabled={busy} onClick={() => void act('Confirm & claim', () => send(wallet, 'bounty', 'claim', [r.id]))}>
                      Confirm & claim
                    </button>
                  )}
                </div>
              )}
              {(r.status === 2 || r.status === 4) && (
                <div className="row">
                  <input
                    placeholder="0x… address to share this one reward with (e.g. accountant)"
                    value={viewer[k] ?? ''}
                    onChange={(e) => setViewer((v) => ({ ...v, [k]: e.target.value }))}
                  />
                  <button
                    className="ghost"
                    disabled={busy || !isAddress(viewer[k] ?? '')}
                    onClick={() => void act('Share reward', () => send(wallet, 'bounty', 'shareReward', [r.id, viewer[k] as Address]))}
                  >
                    Share privately
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </section>

      <section className="card">
        <h3>3 · Your wallet</h3>
        <Balance wallet={wallet} busy={busy} act={act} />
      </section>
    </>
  );
}

function SilencePays({ r, windowSec, busy, act, wallet }: { r: Report; windowSec: number; busy: boolean; act: RoleProps['act']; wallet: Wallet }) {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  const at = Number(r.submittedAt) + windowSec;
  const left = at - now;
  return (
    <div className="row">
      {left > 0 ? (
        <span className="muted">
          Waiting for the company. If it does not answer in {fmtLeft(left)}, you can claim the Low reward yourself.
        </span>
      ) : (
        <>
          <span className="muted">The company did not answer in time.</span>
          <button
            className="primary"
            disabled={busy}
            onClick={() => void act('Silence pays: claim the Low reward', () => send(wallet, 'bounty', 'claimUnanswered', [r.id]))}
          >
            Claim Low reward (no answer)
          </button>
        </>
      )}
    </div>
  );
}

const fmtLeft = (s: number) => (s >= 3600 ? `${Math.ceil(s / 3600)} h` : s >= 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s} s`);

// ----------------------------------------------------------------------------------------------- Live

function Live({ programs, reports, refresh }: { programs: Program[]; reports: Report[]; refresh: () => Promise<void> }) {
  const [secrets, setSecrets] = useState<Record<string, Hex>>({});
  useEffect(() => {
    void Promise.all(
      programs.map(async (p) => {
        const [pool] = (await readBounty('getProgramSecrets', [p.id])) as Hex[];
        return [String(p.id), pool] as const;
      }),
    ).then((e) => setSecrets(Object.fromEntries(e)));
  }, [programs]);
  const hex = (h?: string) => (h ? `${h.slice(0, 10)}…${h.slice(-6)}` : '…');
  return (
    <>
      <section className="card">
        <h3>What anyone can read from the contract, right now</h3>
        <p>
          Read live from{' '}
          <a href={addrLink(BOUNTY)} target="_blank" rel="noreferrer">
            SilentBounty on BSC testnet
          </a>{' '}
          with no wallet. Amounts appear only as <span className="enc">encrypted handles</span>: references to FHE
          ciphertexts that only allowed addresses can decrypt.
        </p>
        <button className="ghost" onClick={() => void refresh()}>
          Refresh
        </button>
      </section>
      <section className="card">
        <h3>Programs ({programs.length})</h3>
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Name · company</th>
              <th>Status</th>
              <th>Pool (encrypted)</th>
            </tr>
          </thead>
          <tbody>
            {programs.map((p) => (
              <tr key={String(p.id)}>
                <td>{String(p.id)}</td>
                <td>
                  {p.name} ·{' '}
                  <a href={addrLink(p.company)} target="_blank" rel="noreferrer">
                    {short(p.company)}
                  </a>
                </td>
                <td>{p.active ? 'active' : 'closing'} · {p.openReports} open</td>
                <td className="enc">{hex(secrets[String(p.id)])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="card">
        <h3>Reports ({reports.length})</h3>
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Program · researcher</th>
              <th>Status</th>
              <th>Report hash</th>
              <th>Reward (encrypted)</th>
            </tr>
          </thead>
          <tbody>
            {reports.map((r) => (
              <tr key={String(r.id)}>
                <td>{String(r.id)}</td>
                <td>
                  #{String(r.programId)} ·{' '}
                  <a href={addrLink(r.researcher)} target="_blank" rel="noreferrer">
                    {short(r.researcher)}
                  </a>
                </td>
                <td>
                  <span className={`st st${r.status}`}>{STATUS[r.status]}</span>
                </td>
                <td className="mono">{hex(r.reportHash)}</td>
                <td className="enc">{/^0x0+$/.test(r.reward) ? '–' : hex(r.reward)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted">
          Public: addresses, names, status, report hashes, timestamps. Encrypted: pool, reward table, severity, rewards,
          balances.
        </p>
      </section>
    </>
  );
}

function msg(e: unknown): string {
  const m = (e as { shortMessage?: string; message?: string })?.shortMessage ?? (e as Error)?.message ?? String(e);
  if (/User rejected|denied/i.test(m)) return 'cancelled in wallet';
  if (/insufficient funds/i.test(m)) return 'not enough tBNB for gas';
  return m.length > 220 ? `${m.slice(0, 220)}…` : m;
}
