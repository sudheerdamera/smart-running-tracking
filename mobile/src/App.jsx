import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import AuthScreen from "./Auth";
import { api, messageFromError, tokens } from "./api";
const ActivityTracker = lazy(() => import("./RunTracker").then((module) => ({ default: module.ActivityTracker })));
const ActivityDetail = lazy(() => import("./RunTracker").then((module) => ({ default: module.ActivityDetail })));
const TrainingChart = lazy(() => import("./TrainingChart"));
const WellnessPage = lazy(() => import("./WellnessFeatures"));
const TrainingPage = lazy(() => import("./TrainingFeatures"));

const km = (meters) => `${(Number(meters || 0) / 1000).toFixed(Number(meters) >= 10000 ? 0 : 1)}`;
const pace = (seconds) => seconds ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` : "—";
const duration = (seconds) => { const n = Math.max(0, Math.floor(seconds || 0)); return `${Math.floor(n / 3600)}:${String(Math.floor((n % 3600) / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`; };

export default function App() {
  const [authenticated, setAuthenticated] = useState(Boolean(tokens.access || tokens.refresh));
  const [profile, setProfile] = useState(null);
  const didInitializeSession = useRef(false);
  useEffect(() => {
    const expire = () => { setAuthenticated(false); setProfile(null); };
    window.addEventListener("smart-rt:auth-expired", expire);
    // React StrictMode replays effects in development. Only bootstrap the saved
    // session once so an expired access token does not trigger duplicate /me calls.
    if (!didInitializeSession.current) {
      didInitializeSession.current = true;
      if (tokens.access || tokens.refresh) {
        api.get("/me/")
          .then(({ data }) => setProfile(data))
          .catch(() => { tokens.clear(); setProfile(null); setAuthenticated(false); });
      }
    }
    return () => window.removeEventListener("smart-rt:auth-expired", expire);
  }, []);
  const logout = async () => {
    try { if (tokens.refresh) await api.post("/auth/logout/", { refresh: tokens.refresh }); } catch { /* The refresh token may already be expired. */ }
    tokens.clear(); setAuthenticated(false); setProfile(null);
  };
  if (!authenticated) return <AuthScreen onAuthenticated={(data) => { setProfile(data); setAuthenticated(true); }} />;
  if (!profile) return <div className="loading-screen"><span className="spinner"/> Securing your session…</div>;
  return <Dashboard profile={profile} onProfile={setProfile} onLogout={logout} />;
}

function Dashboard({ profile, onLogout, onProfile }) {
  const [summary, setSummary] = useState(null); const [activities, setActivities] = useState([]);
  const [activeRun, setActiveRun] = useState(null); const [trackerOpen, setTrackerOpen] = useState(false); const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true); const [error, setError] = useState(""); const [startBusy, setStartBusy] = useState(false);
  const didLoadInitialDashboard = useRef(false);
  const [page, setPage] = useState("overview");
  const [goalEditing, setGoalEditing] = useState(false); const [goal, setGoal] = useState(profile.weekly_goal_km);
  const refresh = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [sum, list] = await Promise.all([api.get("/analytics/summary/?period=week"), api.get("/activities/")]);
      setSummary(sum.data); setActivities(list.data.results || []);
      const inProgress = (list.data.results || []).find((item) => item.status === "recording");
      if (inProgress) { const detail = await api.get(`/activities/${inProgress.id}/`); setActiveRun(detail.data); }
      else setActiveRun(null);
    } catch (issue) { setError(messageFromError(issue)); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => {
    // StrictMode replays effects in development; avoid duplicate initial API reads.
    if (didLoadInitialDashboard.current) return;
    didLoadInitialDashboard.current = true;
    refresh();
  }, [refresh]);
  const startRun = async (title = "Morning run") => {
    setStartBusy(true); setError("");
    try { const { data } = await api.post("/activities/", { title }); setActiveRun(data); setTrackerOpen(true); }
    catch (issue) { setError(messageFromError(issue)); }
    finally { setStartBusy(false); }
  };
  const selectActivity = async (item) => {
    try { const { data } = await api.get(`/activities/${item.id}/`); setSelected(data); }
    catch (issue) { setError(messageFromError(issue)); }
  };
  const saveGoal = async (event) => {
    event.preventDefault();
    try { const { data } = await api.patch("/me/", { weekly_goal_km: Number(goal) }); onProfile(data); setGoalEditing(false); refresh(); }
    catch (issue) { setError(messageFromError(issue)); }
  };
  const completed = activities.filter((item) => item.status === "completed");
  const chartData = useMemo(() => {
    const byDate = new Map((summary?.daily || []).map((item) => [item.date, item.distance_meters]));
    const today = new Date(); const monday = new Date(today); monday.setHours(0, 0, 0, 0); monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
    return Array.from({ length: 7 }, (_, index) => { const day = new Date(monday); day.setDate(monday.getDate() + index); const key = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`; return { day: day.toLocaleDateString(undefined, { weekday: "short" }), km: Number(((byDate.get(key) || 0) / 1000).toFixed(2)) }; });
  }, [summary]);
  return <div className="app-shell">
    <header className="topbar"><div className="brand"><span className="brand-mark">S</span><span>smart<span className="brand-light">rt</span></span></div><nav className="top-nav" aria-label="Main navigation"><button className={page === "overview" ? "active" : ""} onClick={() => setPage("overview")}>Overview</button><button className={page === "wellness" ? "active" : ""} onClick={() => setPage("wellness")}>Wellness</button><button className={page === "training" ? "active" : ""} onClick={() => setPage("training")}>Training</button></nav><div className="topbar-right"><span className="private-chip"><i /> PRIVATE BY DEFAULT</span><button className="profile-pill" onClick={() => setGoalEditing((value) => !value)}><span className="avatar">{(profile.display_name || profile.username || "A").slice(0, 1).toUpperCase()}</span><span>{profile.display_name || profile.username}</span><span className="chevron">⌄</span></button><button className="text-button signout" onClick={onLogout}>Sign out</button></div></header>
    <main className="dashboard">
      {page === "overview" ? <>
      <div className="welcome-row"><div><span className="eyebrow">{new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }).toUpperCase()}</span><h1>Find your rhythm.</h1><p className="muted">Small, steady efforts add up. Let’s see where you are this week.</p></div><button className="button primary start-button" onClick={() => startRun()} disabled={startBusy || Boolean(activeRun)}>{activeRun ? "Run in progress" : startBusy ? "Starting…" : <><span className="play-icon">▶</span> Start a run</>}</button></div>
      {error && <div className="notice error" role="alert">{error}<button className="notice-close" onClick={() => setError("")} aria-label="Dismiss">×</button></div>}
      {activeRun && <section className="resume-card"><div className="resume-icon">◷</div><div><strong>Run in progress</strong><p>Continue recording your route or finish this session.</p></div><button className="button subtle" onClick={() => setTrackerOpen(true)}>Continue run <span>→</span></button></section>}
      <section className="stats-grid" aria-label="This week's training summary">
        <div className="stat-card stat-feature"><div className="stat-top"><span>DISTANCE THIS WEEK</span><span className="stat-symbol">↗</span></div><strong>{loading ? "—" : km(summary?.distance_meters)}<small>km</small></strong><div className="goal-line"><div><span>Weekly goal</span><b>{km(summary?.weekly_goal_distance_meters)} km</b></div><div className="progress"><span style={{ width: `${summary?.weekly_goal_progress_percent || 0}%` }} /></div><small>{summary?.weekly_goal_progress_percent || 0}% complete</small></div></div>
        <div className="stat-card"><div className="stat-top"><span>RUNS</span><span className="stat-symbol">⌁</span></div><strong>{loading ? "—" : summary?.activity_count || 0}<small className="stat-unit">this week</small></strong><p className="stat-foot">One step at a time.</p></div>
        <div className="stat-card"><div className="stat-top"><span>AVERAGE PACE</span><span className="stat-symbol">⏱</span></div><strong>{loading ? "—" : pace(summary?.average_pace_seconds_per_km)}<small className="stat-unit">min/km</small></strong><p className="stat-foot">Across completed runs.</p></div>
      </section>
      <section className="content-grid">
        <div className="panel chart-panel"><div className="panel-heading"><div><span className="eyebrow">CONSISTENCY</span><h2>Your week at a glance</h2></div><span className="range-chip">THIS WEEK</span></div><div className="chart"><Suspense fallback={<div className="chart-loading">Loading chart…</div>}><TrainingChart data={chartData} /></Suspense></div><div className="chart-caption"><span><i className="legend-dot"/> Distance</span><span>Daily totals from saved activities</span></div></div>
        <div className="panel goal-panel"><div className="panel-heading"><div><span className="eyebrow">YOUR PERSONAL TARGET</span><h2>Weekly distance</h2></div><button className="icon-button small" onClick={() => setGoalEditing((value) => !value)} aria-label="Edit weekly goal">✎</button></div><div className="goal-number"><strong>{km(summary?.distance_meters)}</strong><span>of {km(summary?.weekly_goal_distance_meters)} km</span></div><div className="large-progress"><span style={{ width: `${summary?.weekly_goal_progress_percent || 0}%` }} /></div><p className="muted">A goal should support your training, not define it.</p>{goalEditing && <form className="goal-edit" onSubmit={saveGoal}><label htmlFor="weekly-goal">Weekly goal in kilometres</label><div><input id="weekly-goal" type="number" min="1" max="300" value={goal} onChange={(event) => setGoal(event.target.value)} required/><button className="button primary compact">Save</button></div></form>}</div>
      </section>
      <section className="panel activity-panel" id="activities"><div className="panel-heading"><div><span className="eyebrow">YOUR TRAINING LOG</span><h2>Recent activities</h2></div><button className="text-button" onClick={refresh}>Refresh <span>↻</span></button></div>
        {loading ? <div className="empty-state"><div className="spinner"/><p>Loading your activities…</p></div> : completed.length ? <div className="activity-list">{completed.slice(0, 8).map((item) => <button className="activity-row" key={item.id} onClick={() => selectActivity(item)}><span className="activity-type">↗</span><span className="activity-name"><strong>{item.title}</strong><small>{new Date(item.started_at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })} · Run</small></span><span className="activity-value">{km(item.distance_meters)} <small>km</small></span><span className="activity-value">{duration(item.moving_seconds)}</span><span className="activity-value pace-value">{pace(item.average_pace_seconds_per_km)} <small>/km</small></span><span className="row-arrow">→</span></button>)}</div> : <div className="empty-state"><div className="empty-run">⌁</div><h3>Your first run is waiting</h3><p>Start a session to track your route and build your training history.</p><button className="button subtle" onClick={() => startRun()}>Start a run <span>↗</span></button></div>}
      </section>
      <footer className="footer"><span>SMART RT <i>·</i> TRAIN WITH INTENTION</span><span>Routes and activities are private by default.</span></footer>
      </> : page === "wellness" ? <Suspense fallback={<div className="loading-screen"><span className="spinner"/> Loading wellness…</div>}><WellnessPage /></Suspense> : <Suspense fallback={<div className="loading-screen"><span className="spinner"/> Loading training…</div>}><TrainingPage onStartWorkout={startRun} /></Suspense>}
    </main>
    {activeRun && trackerOpen && <Suspense fallback={<div className="overlay"><div className="tracker-panel">Opening run tracker…</div></div>}><ActivityTracker key={activeRun.id} activity={activeRun} onClose={() => { setTrackerOpen(false); refresh(); }} onFinished={() => { setActiveRun(null); setTrackerOpen(false); refresh(); }} /></Suspense>}
    {selected && <Suspense fallback={<div className="overlay"><div className="detail-panel">Loading route…</div></div>}><ActivityDetail activity={selected} onClose={() => setSelected(null)} /></Suspense>}
  </div>;
}
