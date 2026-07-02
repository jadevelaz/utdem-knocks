import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { CircleAlert, Crown, RefreshCw } from "lucide-react";
import logo from "./assets/utdem-logo.webp";

/* ============================================================
   Configuration — everything you'd normally need to touch
   ============================================================ */

// Public Google Sheet holding the weekly data. The sheet must be shared as
// "Anyone with the link → Viewer" and use these exact headers:
// committee_name, week_start, doors_attempted, doors_canvassed
const SHEET_URL =
  "https://docs.google.com/spreadsheets/d/1_owM_zF-gY25fThpm8ZL-PkDbqMI-ElW5n_Cm6YR0CI/edit?usp=sharing";

const PARTY_NAME = "Utah Democratic Party";
const STATE_INITIALS = "UT";
const REPORT_ISSUE_EMAIL = "jade@utdem.org";
const PRIVACY_POLICY_URL = "https://www.utahdemocrats.org/privacy-policy";

// Optional candidate headshots, keyed by lowercase candidate name as it
// appears after parsing (e.g. "jordan smith": "https://.../headshot.jpg").
const HEADSHOTS = {};

/* ============================================================
   Committee-name parsing
   ============================================================ */

function findHeadshot(candidateName) {
  const needle = candidateName.toLowerCase().trim();
  for (const [name, url] of Object.entries(HEADSHOTS)) {
    if (needle.includes(name) || name.includes(needle)) return url;
  }
  return null;
}

// Committee names follow VAN-style conventions, e.g.
//   "HD.030.2026 - Casey Rivera for State House"
//   "CD.02.2026 - Jordan Smith for Congress"
//   "Salt Lake County Democrats" / "Utah Democratic Party" / "Partner - X"
function parseCommittee(raw) {
  if (!raw) {
    return {
      candidateName: "Unknown Campaign",
      office: `${STATE_INITIALS}Dems Campaign`,
      initials: STATE_INITIALS,
      isCandidate: false,
    };
  }

  let name = raw.trim();
  let office = "";
  let isCandidate = true;

  if (name.startsWith("Partner - ")) {
    name = name.replace("Partner - ", "").trim();
    office = "Campaign Partner";
    isCandidate = false;
  } else if (name === PARTY_NAME) {
    office = "State Party";
    isCandidate = false;
  } else if (/(county democrats|democrats of .+ county)/i.test(name)) {
    office = "County Party";
    isCandidate = false;
  } else {
    const dash = name.indexOf("-");
    if (dash !== -1) {
      const code = name.substring(0, dash).trim();
      let rest = name.substring(dash + 1).trim();
      const district = code.replace(/\.202\d$/, "").replace(/\./g, "-");

      if (/\s+for\s+/i.test(rest)) {
        const [candidate, target] = rest.split(/\s+for\s+/i);
        name = candidate.trim();
        const t = target.trim().toLowerCase();
        if (t === "congress") office = `US Congress (${district})`;
        else if (t.includes("state house") || t.includes("house") || t.includes("state representative"))
          office = `State House (${district})`;
        else if (t.includes("state senate") || t.includes("senate"))
          office = `State Senate (${district})`;
        else if (t.includes("city council")) office = `City Council (${district})`;
        else if (t.includes("county council") || t.includes("county commission"))
          office = `County Office (${district})`;
        else office = `${target.trim()} (${district})`;
      } else {
        name = rest;
        office = district;
      }
    }
  }

  const words = name.split(/\s+/).filter(Boolean);
  let initials = STATE_INITIALS;
  if (words.length >= 2) initials = (words[0][0] + words[1][0]).toUpperCase();
  else if (words.length === 1) initials = words[0].substring(0, 2).toUpperCase();

  return {
    candidateName: name,
    office: office || `${STATE_INITIALS}Dems Campaign`,
    initials,
    isCandidate,
  };
}

const AVATAR_STYLES = [
  "bg-brand text-white border-2 border-slate-900",
  "bg-alert text-white border-2 border-slate-900",
  "bg-[#007a87] text-white border-2 border-slate-900",
  "bg-[#2e7d32] text-white border-2 border-slate-900",
  "bg-[#ef6c00] text-white border-2 border-slate-900",
  "bg-[#6a1b9a] text-white border-2 border-slate-900",
  "bg-[#00838f] text-white border-2 border-slate-900",
];

function avatarStyle(name) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return AVATAR_STYLES[Math.abs(hash) % AVATAR_STYLES.length];
}

/* ============================================================
   CSV parsing
   ============================================================ */

function parseCsv(text) {
  const lines = text.split(/\r?\n/);
  if (lines.length <= 1) return [];

  const splitLine = (line) => {
    const cells = [];
    let cell = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') inQuotes = !inQuotes;
      else if (ch === "," && !inQuotes) {
        cells.push(cell.trim());
        cell = "";
      } else cell += ch;
    }
    cells.push(cell.trim());
    return cells;
  };

  const header = splitLine(lines[0]).map((h) => h.toLowerCase().trim());
  const col = {
    committeeName: header.indexOf("committee_name") !== -1 ? header.indexOf("committee_name") : 0,
    weekStart: header.indexOf("week_start") !== -1 ? header.indexOf("week_start") : 1,
    doorsAttempted: header.indexOf("doors_attempted") !== -1 ? header.indexOf("doors_attempted") : 2,
    doorsCanvassed: header.indexOf("doors_canvassed") !== -1 ? header.indexOf("doors_canvassed") : 3,
  };

  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const cells = splitLine(line);
    const committeeName = cells[col.committeeName] || "";
    if (!committeeName) continue;
    rows.push({
      committee_name: committeeName,
      week_start: cells[col.weekStart] || "",
      doors_attempted: parseInt(cells[col.doorsAttempted], 10) || 0,
      doors_canvassed: parseInt(cells[col.doorsCanvassed], 10) || 0,
    });
  }
  return rows;
}

/* ============================================================
   Components
   ============================================================ */

function MetricToggle({ metric, onChange }) {
  const btn = (value, label) => (
    <button
      type="button"
      onClick={() => onChange(value)}
      className={`px-4 py-2 rounded-none text-xs font-black uppercase tracking-wider transition-all duration-150 cursor-pointer ${
        metric === value ? "bg-brand text-white" : "text-slate-700 hover:bg-slate-50"
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="inline-flex bg-white p-1 border-2 border-slate-900 rounded-none shadow-[2px_2px_0px_rgba(15,23,42,1)] select-none">
      {btn("doors_attempted", "Doors Attempted")}
      {btn("doors_canvassed", "Doors Canvassed")}
    </div>
  );
}

function CampaignRow({ rank, committeeName, score, topScore, index }) {
  const { candidateName, office, initials } = parseCommittee(committeeName);
  const [imgFailed, setImgFailed] = useState(false);
  const headshot = findHeadshot(candidateName);
  const barWidth = topScore > 0 ? Math.min(100, Math.max(0, (score / topScore) * 100)) : 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: index * 0.03, ease: "easeOut" }}
      className="grid grid-cols-[36px_44px_1fr_100px] md:grid-cols-[40px_48px_1.5fr_3fr_120px] items-center gap-3 p-3.5 bg-white border-2 border-slate-900 rounded-none shadow-[2px_2px_0px_rgba(15,23,42,1)] hover:shadow-[4px_4px_0px_rgba(15,23,42,1)] hover:-translate-y-0.5 transition-all duration-200"
    >
      <span className="font-black text-slate-900 text-lg md:text-xl select-none text-center">
        {String(rank).padStart(2, "0")}
      </span>
      <div
        className={`w-10 h-10 md:w-11 md:h-11 rounded-full flex items-center justify-center font-black text-sm md:text-base tracking-wider shadow-sm select-none overflow-hidden ${avatarStyle(candidateName)}`}
      >
        {headshot && !imgFailed ? (
          <img
            src={headshot}
            alt={candidateName}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          initials
        )}
      </div>
      <div className="flex flex-col min-w-0 pr-2">
        <span className="font-extrabold text-sm md:text-base text-slate-900 truncate">{candidateName}</span>
        <span className="text-[10px] md:text-xs font-bold text-slate-500 uppercase tracking-tight truncate mt-0.5">
          {office}
        </span>
      </div>
      <div className="hidden md:block h-3.5 bg-slate-100 border border-slate-300 rounded-none overflow-hidden mx-4 relative">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${barWidth}%` }}
          transition={{ duration: 0.6, delay: 0.1 + index * 0.02, ease: "easeOut" }}
          className="h-full bg-brand border-r border-slate-900"
        />
      </div>
      <div className="text-right flex flex-col justify-center">
        <span className="font-black text-base md:text-lg text-slate-900 font-mono">
          {new Intl.NumberFormat().format(score)}
        </span>
        <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none mt-0.5">
          Doors
        </span>
      </div>
    </motion.div>
  );
}

/* ============================================================
   App
   ============================================================ */

export default function App() {
  const [metric, setMetric] = useState("doors_attempted");
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [championImgFailed, setChampionImgFailed] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const match = SHEET_URL.match(/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
      if (!match) throw new Error("Invalid Google Sheets URL format configured.");
      const csvUrl = `https://docs.google.com/spreadsheets/d/${match[1]}/export?format=csv`;
      const res = await fetch(csvUrl);
      if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
      const rows = parseCsv(await res.text());
      if (rows.length === 0) {
        throw new Error(
          "Could not parse campaign data from Sheet CSV. Make sure headers match exactly: committee_name, week_start, doors_attempted, doors_canvassed"
        );
      }
      setRecords(rows);
      setLastUpdated(
        new Date().toLocaleString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          timeZoneName: "short",
        })
      );
    } catch (err) {
      console.error("Fetch Error:", err);
      setError(
        "There has been an error loading the Coordinated Campaign Leaderboard. Please verify your web connection, or contact UDP HQ to report an outage."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const sorted = [...records].sort((a, b) => b[metric] - a[metric]);
  const champion = sorted[0];
  const runnersUp = sorted.slice(1);

  useEffect(() => {
    setChampionImgFailed(false);
  }, [champion?.committee_name]);

  const championScore = champion ? champion[metric] : 0;
  const championInfo = champion ? parseCommittee(champion.committee_name) : null;
  const championHeadshot = championInfo ? findHeadshot(championInfo.candidateName) : null;

  return (
    <div className="min-h-screen bg-[#f3f4f6] flex flex-col justify-between font-sans text-slate-900 selection:bg-brand selection:text-white relative">
      <header className="bg-brand border-b-4 border-slate-900 px-6 py-6 md:py-8 sticky top-0 z-40">
        <div className="max-w-5xl mx-auto flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="flex flex-col items-center md:flex-row gap-4 text-center md:text-left w-full justify-center md:justify-start">
            <div className="bg-white border-2 border-slate-900 px-3 py-2 shadow-[2px_2px_0px_rgba(15,23,42,1)] shrink-0">
              <img
                src={logo}
                alt="Utah Democratic Party Logo"
                className="h-8 md:h-12 w-auto object-contain"
                onError={(e) => {
                  e.currentTarget.parentElement.style.display = "none";
                }}
              />
            </div>
            <div>
              <h1 className="text-4xl md:text-5xl font-black text-white tracking-tighter uppercase leading-none">
                DOOR MVPS
              </h1>
              <p className="text-xs md:text-sm text-blue-100 font-bold uppercase tracking-wider mt-1.5">
                Top Campaigns of the Last Week
              </p>
            </div>
          </div>
          <div className="shrink-0 self-center md:self-auto">
            <MetricToggle metric={metric} onChange={setMetric} />
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-8 md:py-12">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 space-y-4">
            <RefreshCw className="animate-spin text-brand" size={48} />
            <p className="text-slate-600 font-black text-xs uppercase tracking-widest text-center">
              Synchronizing with Coordinated Canvass Database...
            </p>
          </div>
        ) : error ? (
          <div className="bg-white border-4 border-slate-900 rounded-none p-8 max-w-xl mx-auto text-center space-y-5 my-12 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
            <div className="inline-flex p-3 bg-red-100 border-2 border-slate-900 rounded-none text-alert">
              <CircleAlert size={36} />
            </div>
            <h3 className="text-xl font-black uppercase text-slate-950 tracking-tight">
              Leaderboard Synchronization Failed
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed max-w-md mx-auto">{error}</p>
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={fetchData}
                className="bg-brand hover:bg-brand/90 text-white font-black text-xs py-3 px-6 border-2 border-slate-900 rounded-none uppercase tracking-wider transition-all shadow-[2px_2px_0px_rgba(0,0,0,1)] hover:shadow-[4px_4px_0px_rgba(0,0,0,1)] active:translate-x-0.5 active:translate-y-0.5 cursor-pointer"
              >
                Retry Connection
              </button>
            </div>
          </div>
        ) : records.length === 0 ? (
          <div className="bg-white border-4 border-slate-900 rounded-none p-12 text-center max-w-xl mx-auto space-y-5 my-12 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
            <div className="inline-flex p-3 bg-blue-50 border-2 border-slate-900 rounded-none text-brand">
              <RefreshCw size={36} className="animate-spin" />
            </div>
            <h3 className="text-xl font-black text-slate-950 uppercase">No Campaign Records</h3>
            <p className="text-sm text-slate-600 leading-relaxed max-w-sm mx-auto">
              We are currently querying the official UTDems Coordinated database. If this takes too long,
              please check your network connection.
            </p>
          </div>
        ) : (
          <div className="space-y-10 animate-fadeIn">
            {champion && championInfo && (
              <div className="bg-brand text-white border-4 border-slate-900 rounded-none p-5 md:p-6 pt-10 md:pt-10 flex flex-col md:flex-row md:items-center md:justify-between gap-6 relative shadow-[5px_5px_0px_0px_rgba(15,23,42,1)]">
                <div className="absolute top-0 left-0 bg-gold text-slate-950 text-[10px] md:text-xs font-black px-3.5 py-1.5 border-r-2 border-b-2 border-slate-900 uppercase tracking-widest">
                  Top Campaign Last Week
                </div>
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 flex-1">
                  <div className="flex items-center gap-4 shrink-0">
                    <div className="w-14 h-14 md:w-16 md:h-16 rounded-full bg-white border-3 border-slate-900 text-brand flex items-center justify-center font-black text-xl md:text-2xl tracking-wider shrink-0 select-none shadow overflow-hidden">
                      {championHeadshot && !championImgFailed ? (
                        <img
                          src={championHeadshot}
                          alt={championInfo.candidateName}
                          referrerPolicy="no-referrer"
                          onError={() => setChampionImgFailed(true)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        championInfo.initials
                      )}
                    </div>
                    <div className="text-left">
                      <h2 className="text-xl md:text-2xl lg:text-3xl font-black tracking-tight leading-none uppercase">
                        {championInfo.candidateName}
                      </h2>
                      <p className="text-xs md:text-sm text-gold font-bold uppercase tracking-wider mt-1.5">
                        {championInfo.office}
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4 sm:gap-6 flex-1 lg:max-w-md w-full">
                    <div className="bg-brand-dark/60 p-3.5 border-2 border-slate-900 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] flex flex-col justify-center">
                      <span className="text-[9px] md:text-[10px] text-white/70 font-black uppercase tracking-wider block mb-1">
                        Doors Attempted
                      </span>
                      <span
                        className={`text-2xl md:text-3xl font-black tracking-tight ${
                          metric === "doors_attempted" ? "text-gold" : "text-white"
                        }`}
                      >
                        {new Intl.NumberFormat().format(champion.doors_attempted)}
                      </span>
                    </div>
                    <div className="bg-brand-dark/60 p-3.5 border-2 border-slate-900 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] flex flex-col justify-center">
                      <span className="text-[9px] md:text-[10px] text-white/70 font-black uppercase tracking-wider block mb-1">
                        Doors Canvassed
                      </span>
                      <span
                        className={`text-2xl md:text-3xl font-black tracking-tight ${
                          metric === "doors_canvassed" ? "text-gold" : "text-white"
                        }`}
                      >
                        {new Intl.NumberFormat().format(champion.doors_canvassed)}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="hidden md:block bg-gold p-2.5 rounded-none border-2 border-slate-900 text-slate-950 shadow-[2px_2px_0px_rgba(0,0,0,1)] shrink-0 self-center">
                  <Crown size={28} className="animate-pulse" />
                </div>
              </div>
            )}

            <div className="space-y-4">
              <h3 className="text-[10px] sm:text-xs font-black text-slate-500 tracking-widest uppercase pb-2 border-b-2 border-slate-900 flex flex-row items-center justify-between gap-2">
                <span className="truncate">Data Updated On Mondays</span>
                <span className="font-mono text-[9px] sm:text-[10px] text-slate-600 bg-amber-100 border border-slate-900 px-2 py-0.5 whitespace-nowrap shrink-0">
                  Data Last Updated: {records[0]?.week_start || "Pending"}
                </span>
              </h3>
              <div className="flex flex-col gap-3">
                {runnersUp.length > 0 ? (
                  runnersUp.map((row, i) => (
                    <CampaignRow
                      key={`${row.committee_name}-${i}`}
                      rank={i + 2}
                      committeeName={row.committee_name}
                      score={row[metric]}
                      topScore={championScore}
                      index={i}
                    />
                  ))
                ) : (
                  <div className="text-center py-8 bg-white border-2 border-slate-300 rounded-none">
                    <p className="text-xs text-slate-500 uppercase font-bold tracking-wider">
                      No matching runner-up campaigns found in the dataset.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      <footer className="bg-white border-t-4 border-slate-900 px-6 py-8 mt-12 text-center text-xs text-slate-700 font-bold uppercase tracking-wider">
        <div className="max-w-5xl mx-auto space-y-4">
          <div className="inline-block bg-slate-100 border-2 border-slate-900 px-4 py-2 font-black text-[10px] md:text-xs">
            Paid for and authorized by the {PARTY_NAME} © 2026
          </div>
          <div className="flex flex-wrap justify-center items-center gap-x-4 gap-y-2 pt-2">
            <a
              href={`mailto:${REPORT_ISSUE_EMAIL}`}
              className="hover:text-brand underline decoration-2 underline-offset-4 transition-colors font-extrabold"
            >
              Report Issue
            </a>
            <span className="text-slate-300">|</span>
            <a
              href={PRIVACY_POLICY_URL}
              target="_blank"
              referrerPolicy="no-referrer"
              className="hover:text-brand underline decoration-2 underline-offset-4 transition-colors font-extrabold"
            >
              Privacy Policy
            </a>
            <span className="text-slate-300">|</span>
            <span className="text-slate-500 font-normal">A UTDEM Digital Experience</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
