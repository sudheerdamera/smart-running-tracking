import React, { useEffect, useRef, useState } from "react";
import { api, messageFromError } from "./api";

const ratingFields = [
  ["energy", "Energy", "How energized do you feel?"],
  ["sleep_quality", "Sleep quality", "How restorative did sleep feel?"],
  ["fatigue", "Fatigue", "How tired do you feel?"],
  ["soreness", "Soreness", "How sore do your muscles feel?"],
];
const exercises = {
  box: { name: "Box breathing", phases: [["Inhale", 4], ["Hold", 4], ["Exhale", 4], ["Hold", 4]], note: "Follow an even, comfortable rhythm." },
  steady: { name: "Even flow", phases: [["Inhale", 4], ["Exhale", 4]], note: "Let each breath feel easy and unforced." },
  long_exhale: { name: "Longer exhale", phases: [["Inhale", 4], ["Exhale", 6]], note: "Keep the exhale gentle; return to normal breathing anytime." },
};

export default function WellnessPage() {
  const [form, setForm] = useState({ energy: 3, sleep_quality: 3, fatigue: 2, soreness: 1, note: "" });
  const [checkins, setCheckins] = useState([]); const [sessions, setSessions] = useState([]);
  const [busy, setBusy] = useState(false); const [notice, setNotice] = useState(""); const [error, setError] = useState("");
  const [exercise, setExercise] = useState("box"); const [target, setTarget] = useState(60);
  const [elapsed, setElapsed] = useState(0); const [active, setActive] = useState(false); const [complete, setComplete] = useState(false);
  const saved = useRef(false); const pattern = exercises[exercise]; const cycleLength = pattern.phases.reduce((sum, phase) => sum + phase[1], 0);
  useEffect(() => {
    Promise.all([api.get("/wellness/check-ins/"), api.get("/wellness/breathing-sessions/")]).then(([checkinResponse, breathingResponse]) => {
      const rows = checkinResponse.data.results || []; setCheckins(rows);
      const today = new Date().toISOString().slice(0, 10); const existing = rows.find((item) => item.check_in_date === today);
      if (existing) setForm({ energy: existing.energy, sleep_quality: existing.sleep_quality, fatigue: existing.fatigue, soreness: existing.soreness, note: existing.note || "" });
      setSessions(breathingResponse.data.results || []);
    }).catch((issue) => setError(messageFromError(issue)));
  }, []);
  useEffect(() => { if (!active) return undefined; const timer = window.setInterval(() => setElapsed((value) => Math.min(target, value + 1)), 1000); return () => window.clearInterval(timer); }, [active, target]);
  useEffect(() => {
    if (!active || elapsed < target || saved.current) return;
    saved.current = true; setActive(false); setComplete(true);
    api.post("/wellness/breathing-sessions/", { exercise, duration_seconds: target, cycles: Math.max(1, Math.floor(target / cycleLength)) })
      .then(({ data }) => setSessions((rows) => [data, ...rows]))
      .catch((issue) => setError(messageFromError(issue)));
  }, [active, elapsed, target, exercise, cycleLength]);
  const saveCheckin = async (event) => {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try { const { data } = await api.post("/wellness/check-ins/", form); setCheckins((rows) => [data, ...rows.filter((item) => item.check_in_date !== data.check_in_date)]); setNotice("Your check-in was saved. These ratings are self-reported."); }
    catch (issue) { setError(messageFromError(issue)); }
    finally { setBusy(false); }
  };
  const resetTimer = () => { setActive(false); setComplete(false); setElapsed(0); saved.current = false; };
  let phaseName = "Ready"; let phaseRemaining = 0;
  if (active || complete) { let position = elapsed % cycleLength; for (const [name, seconds] of pattern.phases) { if (position < seconds) { phaseName = name; phaseRemaining = seconds - position; break; } position -= seconds; } }
  const minutes = Math.floor(elapsed / 60); const seconds = elapsed % 60;
  return <div className="feature-page">
    <div className="feature-heading"><div><span className="eyebrow">WELLNESS & RECOVERY</span><h1>Check in with yourself.</h1><p className="muted">A simple reflection to help shape a more thoughtful training week.</p></div><span className="self-report-tag">SELF-REPORTED ONLY</span></div>
    {error && <div className="notice error" role="alert">{error}</div>}{notice && <div className="notice success" role="status">{notice}</div>}
    <div className="wellness-grid">
      <section className="panel checkin-panel"><div className="panel-heading"><div><span className="eyebrow">DAILY REFLECTION</span><h2>How are you feeling today?</h2></div><span className="date-chip">{new Date().toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span></div>
        <form onSubmit={saveCheckin} className="checkin-form">{ratingFields.map(([key, label, prompt]) => <fieldset className="rating-field" key={key}><legend>{label}<small>{prompt}</small></legend><div className="rating-options" role="radiogroup" aria-label={label}>{[1, 2, 3, 4, 5].map((value) => <label key={value} className={Number(form[key]) === value ? "rating-choice selected" : "rating-choice"}><input type="radio" name={key} value={value} checked={Number(form[key]) === value} onChange={() => setForm((current) => ({ ...current, [key]: value }))}/><span>{value}</span></label>)}</div><div className="rating-scale"><span>Low</span><span>High</span></div></fieldset>)}
          <label className="note-label">A note for yourself <span>OPTIONAL</span><textarea maxLength={300} rows={2} value={form.note} onChange={(event) => setForm((current) => ({ ...current, note: event.target.value }))} placeholder="Anything you want to remember about today?" /></label>
          <button className="button primary" disabled={busy}>{busy ? "Saving…" : "Save today's check-in"}<span>↗</span></button>
        </form>
        <p className="privacy-caption">Ratings are personal reflections, not sensor measurements or a medical assessment.</p>
      </section>
      <section className="panel breathing-panel"><div className="panel-heading"><div><span className="eyebrow">GUIDED BREATHING</span><h2>Take a breathing break</h2></div><span className="breath-icon">◌</span></div>
        <p className="muted">Choose a comfortable rhythm and duration. Stop or return to normal breathing whenever you like.</p>
        {!active && !complete && <div className="breathing-setup"><label>Exercise<select value={exercise} onChange={(event) => setExercise(event.target.value)}>{Object.entries(exercises).map(([key, item]) => <option value={key} key={key}>{item.name}</option>)}</select></label><label>Duration<select value={target} onChange={(event) => setTarget(Number(event.target.value))}><option value={60}>1 minute</option><option value={180}>3 minutes</option><option value={300}>5 minutes</option></select></label><p>{pattern.note}</p><button className="button primary" onClick={() => { setElapsed(0); saved.current = false; setActive(true); }}>Begin session <span>→</span></button></div>}
        {(active || complete) && <div className="breathing-timer"><div className={active ? "breath-orb animating" : "breath-orb"}><span>{complete ? "Done" : phaseName}</span><strong>{complete ? "✓" : phaseRemaining}</strong></div><div className="breathing-clock">{String(minutes).padStart(2, "0")}:{String(seconds).padStart(2, "0")} <small>/ {Math.floor(target / 60)}:00</small></div><p>{complete ? "Session saved to your breathing history." : pattern.note}</p>{active ? <div className="breath-controls"><button className="button subtle" onClick={() => setActive(false)}>Pause</button><button className="text-button" onClick={resetTimer}>End session</button></div> : complete ? <button className="button subtle" onClick={resetTimer}>Done</button> : <div className="breath-controls"><button className="button primary" onClick={() => setActive(true)}>Resume</button><button className="text-button" onClick={resetTimer}>End session</button></div>}</div>}
      </section>
    </div>
    <section className="panel history-panel"><div className="panel-heading"><div><span className="eyebrow">YOUR RECENT REFLECTIONS</span><h2>Check-in history</h2></div><span className="self-report-tag">SELF-REPORTED</span></div>{checkins.length ? <div className="checkin-history">{checkins.slice(0, 7).map((item) => <article key={item.id} className="checkin-row"><div><strong>{new Date(`${item.check_in_date}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</strong><small>{item.note || "Daily reflection"}</small></div><span>Energy <b>{item.energy}/5</b></span><span>Sleep <b>{item.sleep_quality}/5</b></span><span>Fatigue <b>{item.fatigue}/5</b></span><span>Soreness <b>{item.soreness}/5</b></span></article>)}</div> : <div className="feature-empty">Your saved check-ins will appear here.</div>}</section>
    <section className="panel history-panel"><div className="panel-heading"><div><span className="eyebrow">MINDFUL MOMENTS</span><h2>Breathing history</h2></div></div>{sessions.length ? <div className="breathing-history">{sessions.slice(0, 8).map((item) => <div className="breath-history-row" key={item.id}><span className="breath-history-icon">◌</span><div><strong>{exercises[item.exercise]?.name || item.exercise}</strong><small>{new Date(item.completed_at).toLocaleString()}</small></div><span>{Math.round(item.duration_seconds / 60)} min</span><span>{item.cycles} cycles</span></div>)}</div> : <div className="feature-empty">Complete a guided session to begin your history.</div>}</section>
  </div>;
}
