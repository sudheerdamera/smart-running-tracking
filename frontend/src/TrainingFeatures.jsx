import React, { useCallback, useEffect, useState } from "react";
import { api, messageFromError } from "./api";

const km = (meters) => `${(Number(meters || 0) / 1000).toFixed(Number(meters) >= 10000 ? 0 : 1)}`;
const dateLabel = (value) => new Date(`${value}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });

export default function TrainingPage({ onStartWorkout }) {
  const [plan, setPlan] = useState(null); const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false);
  const [error, setError] = useState(""); const [notice, setNotice] = useState(""); const [editing, setEditing] = useState(null);
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { const { data } = await api.get("/training/plan/current/"); setPlan(data.plan); }
    catch (issue) { setError(messageFromError(issue)); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const generate = async () => {
    setBusy(true); setError(""); setNotice("");
    try { const { data } = await api.post("/training/plan/generate/"); setPlan(data); setNotice("Your weekly plan is ready. Adjust any workout to fit your week."); }
    catch (issue) { setError(messageFromError(issue)); }
    finally { setBusy(false); }
  };
  const updateWorkout = async (id, changes) => {
    setError("");
    try { const { data } = await api.patch(`/training/workouts/${id}/`, changes); setPlan((current) => ({ ...current, workouts: current.workouts.map((workout) => workout.id === id ? data : workout) })); setEditing(null); }
    catch (issue) { setError(messageFromError(issue)); }
  };
  return <div className="feature-page">
    <div className="feature-heading"><div><span className="eyebrow">PERSONAL TRAINING</span><h1>A plan that adapts.</h1><p className="muted">A simple weekly structure you can shape around your own schedule.</p></div><button className="button primary" onClick={generate} disabled={busy}>{busy ? "Building plan…" : plan ? "Refresh recommendation" : "Create my weekly plan"}<span>↗</span></button></div>
    {error && <div className="notice error" role="alert">{error}</div>}{notice && <div className="notice success" role="status">{notice}</div>}
    {loading ? <section className="panel feature-loading"><span className="spinner"/> Loading your plan…</section> : plan ? <>
      <section className="plan-summary panel"><div><span className="eyebrow">WEEK OF {dateLabel(plan.week_start_date).toUpperCase()}</span><h2>{km(plan.weekly_target_meters)} km <small>weekly target</small></h2><p>{plan.recommendation_reason}</p></div><span className={plan.recovery_adjusted ? "plan-status adjusted" : "plan-status"}>{plan.recovery_adjusted ? "EASIER WEEK SUGGESTED" : "ADJUSTABLE PLAN"}</span></section>
      <section className="workout-list">{plan.workouts.map((workout, index) => <article className="workout-card panel" key={workout.id}><div className="workout-date"><span>0{index + 1}</span><strong>{dateLabel(workout.scheduled_date)}</strong></div><div className="workout-main"><span className={`workout-kind ${workout.kind}`}>{workout.kind.replace("_", " ")}</span><h3>{workout.title}</h3><p>{workout.kind === "long" ? "Keep the effort comfortable and steady." : workout.kind === "steady" ? "A controlled effort; finish feeling like you could do more." : "An easy pace that leaves room to recover."}</p></div><div className="workout-distance"><strong>{km(workout.target_distance_meters)}</strong><small>km</small></div><div className="workout-status"><span className={`status-label ${workout.status}`}>{workout.status}</span><div className="workout-actions"><button className="text-button" onClick={() => setEditing(editing === workout.id ? null : workout.id)}>Adjust</button><button className="text-button" onClick={() => onStartWorkout(workout.title)}>Start run</button></div></div>
      {editing === workout.id && <form className="workout-edit" onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget); updateWorkout(workout.id, { title: data.get("title"), target_distance_meters: Math.round(Number(data.get("distance")) * 1000) }); }}><label>Workout name<input name="title" defaultValue={workout.title} maxLength="100" required /></label><label>Distance (km)<input name="distance" type="number" min="0" step="0.1" defaultValue={km(workout.target_distance_meters)} required /></label><button className="button primary compact">Save changes</button></form>}
      <div className="workout-status-controls"><button onClick={() => updateWorkout(workout.id, { status: "completed" })}>Mark complete</button><button onClick={() => updateWorkout(workout.id, { status: "skipped" })}>Skip</button><button onClick={() => updateWorkout(workout.id, { status: "scheduled" })}>Reset</button></div></article>)}</section>
    </> : <section className="panel plan-empty"><div className="empty-run">↗</div><h2>Start with a flexible week.</h2><p>Smart RT will use your recent completed runs and any recent self-reported check-ins to suggest an editable structure. When there’s no training history yet, it starts with a modest beginner week.</p><button className="button primary" onClick={generate} disabled={busy}>{busy ? "Building plan…" : "Create my weekly plan"}<span>↗</span></button></section>}
    <section className="plan-note"><span>HOW THIS WORKS</span><p>Recommendations use saved activity history and your self-reported check-ins. They are adjustable training suggestions, not a medical assessment. You choose what to follow.</p></section>
  </div>;
}

