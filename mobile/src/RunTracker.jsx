import React, { useCallback, useEffect, useRef, useState } from "react";
import { CircleMarker, MapContainer, Polyline, TileLayer, useMap } from "react-leaflet";
import { Capacitor } from "@capacitor/core";
import { Geolocation } from "@capacitor/geolocation";
import { api, messageFromError } from "./api";

const km = (meters) => (Number(meters || 0) / 1000).toFixed(Number(meters) >= 10000 ? 0 : 1);
const pace = (seconds) => seconds ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` : "—";
const duration = (seconds) => { const n = Math.max(0, Math.floor(seconds || 0)); return `${Math.floor(n / 3600)}:${String(Math.floor((n % 3600) / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`; };
const haversine = (a, b) => { const rad = (x) => x * Math.PI / 180; const p1 = rad(a.latitude); const p2 = rad(b.latitude); const x = Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(rad(b.longitude - a.longitude) / 2) ** 2; return 6371000 * 2 * Math.asin(Math.sqrt(Math.min(1, x))); };

export function FitMap({ points = [], className = "" }) {
  const positions = points.map((point) => [point.latitude, point.longitude]);
  if (positions.length < 2) return <div className={`map-empty ${className}`}><div className="map-empty-icon">⌁</div><span>Route details will appear as GPS points are recorded.</span></div>;
  return <div className={`map-wrap ${className}`}><MapContainer center={positions[Math.floor(positions.length / 2)]} zoom={14} scrollWheelZoom={false} className="leaflet-map">
    <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
    <FitBounds positions={positions} /><Polyline positions={positions} pathOptions={{ color: "#b6eb57", weight: 5, opacity: .92 }} />
    <CircleMarker center={positions[0]} radius={6} pathOptions={{ color: "#111811", fillColor: "#b6eb57", fillOpacity: 1 }} />
    <CircleMarker center={positions.at(-1)} radius={6} pathOptions={{ color: "#111811", fillColor: "#fb8e62", fillOpacity: 1 }} />
  </MapContainer></div>;
}
function FitBounds({ positions }) { const map = useMap(); useEffect(() => { if (positions.length) map.fitBounds(positions, { padding: [30, 30] }); }, [map, positions]); return null; }

export function ActivityTracker({ activity, onClose, onFinished }) {
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(Boolean(activity.paused_at));
  const [gpsError, setGpsError] = useState(""); const [uploadError, setUploadError] = useState("");
  const [gpsStatus, setGpsStatus] = useState("GPS not started");
  const [points, setPoints] = useState(activity.points || []);
  const [distance, setDistance] = useState(Number(activity.distance_meters || 0));
  const [elapsed, setElapsed] = useState(0); const [busy, setBusy] = useState(false);
  const watchId = useRef(null); const queue = useRef([]); const sending = useRef(false);
  const elapsedBase = useRef(0); const gpsStartedAt = useRef(null);
  const lastValid = useRef((activity.points || []).at(-1));
  const stopWatching = useCallback(() => {
    const id = watchId.current;
    if (id !== null) {
      if (Capacitor.isNativePlatform()) {
        void Geolocation.clearWatch({ id: String(id) }).catch(() => {});
      } else if (navigator.geolocation) {
        navigator.geolocation.clearWatch(Number(id));
      }
    }
    watchId.current = null;
    if (gpsStartedAt.current !== null) {
      elapsedBase.current += Math.floor((Date.now() - gpsStartedAt.current) / 1000);
      gpsStartedAt.current = null;
      setElapsed(elapsedBase.current);
    }
    setRunning(false);
  }, []);
  const flushPoints = useCallback(async () => {
    if (sending.current) return false;
    if (!queue.current.length) return true;
    sending.current = true; const batch = queue.current.splice(0, queue.current.length);
    try { await api.post(`/activities/${activity.id}/points/`, { points: batch }); setUploadError(""); return true; }
    catch (error) { queue.current = [...batch, ...queue.current]; setUploadError(messageFromError(error)); return false; }
    finally { sending.current = false; }
  }, [activity.id]);
  const beginGps = async () => {
    setGpsError(""); setUploadError("");
    if (paused) { try { await api.post(`/activities/${activity.id}/resume/`); setPaused(false); } catch (error) { setGpsError(messageFromError(error)); return; } }
    const onPosition = (position) => {
      if (!position) return;
      const accuracy = Number(position.coords.accuracy);
      const sample = { sampled_at: new Date(position.timestamp || Date.now()).toISOString(), latitude: position.coords.latitude, longitude: position.coords.longitude, accuracy_m: Number.isFinite(accuracy) ? accuracy : null };
      setGpsStatus(sample.accuracy_m === null ? "GPS fix received" : `GPS accuracy ±${Math.round(sample.accuracy_m)} m${sample.accuracy_m > 50 ? " · move to a clearer outdoor area" : ""}`);
      setPoints((current) => [...current, sample]);
      if (sample.accuracy_m === null || sample.accuracy_m <= 50) {
        if (lastValid.current) {
          const previous = lastValid.current; const seconds = (Date.parse(sample.sampled_at) - Date.parse(previous.sampled_at)) / 1000; const meters = haversine(previous, sample);
          if (seconds > 0 && seconds <= 60 && meters / seconds <= 12) { setDistance((current) => current + meters); lastValid.current = sample; }
          else if (seconds > 60) lastValid.current = sample;
        } else lastValid.current = sample;
      }
      queue.current.push(sample); if (queue.current.length >= 10) flushPoints();
    };
    const onLocationError = (error) => {
      setGpsStatus("Waiting for a usable GPS fix");
      setGpsError(error?.code === 1 || error?.message?.includes("permission")
        ? "Location permission is blocked. Allow location access for Smart RT to record the route."
        : "GPS signal is unavailable right now. Smart RT will keep trying.");
    };
    const options = { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000 };
    setGpsStatus("Waiting for GPS fix…");
    if (Capacitor.isNativePlatform()) {
      try {
        let permission = await Geolocation.checkPermissions();
        if (permission.location !== "granted") {
          permission = await Geolocation.requestPermissions({ permissions: ["location"] });
        }
        if (permission.location !== "granted") {
          onLocationError({ code: 1 });
          return;
        }
        watchId.current = await Geolocation.watchPosition(options, (position, error) => {
          if (error) onLocationError(error);
          else onPosition(position);
        });
      } catch (error) {
        onLocationError(error);
        return;
      }
    } else {
      if (!navigator.geolocation) { setGpsError("Location is not available in this browser. You can still finish this session."); return; }
      watchId.current = navigator.geolocation.watchPosition(onPosition, onLocationError, options);
    }
    gpsStartedAt.current = Date.now();
    setElapsed(elapsedBase.current);
    setRunning(true); setPaused(false);
  };
  useEffect(() => {
    if (!running || gpsStartedAt.current === null) return undefined;
    const tick = () => setElapsed(elapsedBase.current + Math.floor((Date.now() - gpsStartedAt.current) / 1000));
    tick(); const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [running]);
  useEffect(() => { if (!running) return undefined; const timer = window.setInterval(flushPoints, 8000); return () => window.clearInterval(timer); }, [running, flushPoints]);
  useEffect(() => () => {
    const id = watchId.current;
    if (id === null) return;
    if (Capacitor.isNativePlatform()) void Geolocation.clearWatch({ id: String(id) }).catch(() => {});
    else if (navigator.geolocation) navigator.geolocation.clearWatch(Number(id));
  }, []);
  const pauseRun = async () => { setBusy(true); stopWatching(); const saved = await flushPoints(); if (!saved) { setBusy(false); return; } try { await api.post(`/activities/${activity.id}/pause/`); setPaused(true); } catch (error) { setGpsError(messageFromError(error)); } finally { setBusy(false); } };
  const finishRun = async () => { setBusy(true); stopWatching(); const saved = await flushPoints(); if (!saved) { setBusy(false); return; } try { const { data } = await api.post(`/activities/${activity.id}/finish/`); onFinished(data); } catch (error) { setUploadError(messageFromError(error)); setBusy(false); } };
  return <div className="overlay tracker-overlay" role="dialog" aria-modal="true" aria-labelledby="tracker-title"><div className="tracker-panel">
    <header className="tracker-head"><div><span className="eyebrow">LIVE RUN</span><h2 id="tracker-title">{activity.title}</h2></div><button className="icon-button" onClick={onClose} aria-label="Close tracker">×</button></header>
    <div className="tracker-stats"><div className="tracker-distance"><span>DISTANCE</span><strong>{distance < 1000 ? Math.round(distance) : km(distance)}<small> {distance < 1000 ? "m" : "km"}</small></strong><em>{points.length} GPS samples</em><em>{gpsStatus}</em></div><div><span>ELAPSED</span><strong>{duration(elapsed)}</strong></div><div><span>AVG PACE</span><strong>{distance > 0 ? pace(Math.round(elapsed / (distance / 1000))) : "—"}<small> /km</small></strong></div></div>
    <FitMap points={points} className="tracker-map" />
    {gpsError && <div className="notice warning" role="status">{gpsError}</div>}{uploadError && <div className="notice error" role="alert">{uploadError}<button className="text-button" onClick={flushPoints}>Retry upload</button></div>}
    <div className="tracker-actions">{!running ? <button className="button primary" onClick={beginGps} disabled={busy}>{paused ? "Resume GPS" : "Start GPS"}</button> : <button className="button subtle" onClick={pauseRun} disabled={busy}>Pause</button>}<button className="button finish" onClick={finishRun} disabled={busy}>{busy ? "Saving…" : "Finish run"}</button></div>
    <p className="tracker-foot">Your route is private by default. GPS quality is checked on the server before metrics are saved.</p>
  </div></div>;
}

export function ActivityDetail({ activity, onClose }) {
  if (!activity) return null;
  return <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="activity-detail-title" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><article className="detail-panel">
    <header className="tracker-head"><div><span className="eyebrow">RUN DETAIL</span><h2 id="activity-detail-title">{activity.title}</h2></div><button className="icon-button" onClick={onClose} aria-label="Close activity details">×</button></header>
    <div className="detail-stats"><Metric label="Distance" value={`${km(activity.distance_meters)} km`} /><Metric label="Moving time" value={duration(activity.moving_seconds)} /><Metric label="Pace" value={`${pace(activity.average_pace_seconds_per_km)} /km`} /></div>
    <FitMap points={activity.points} className="detail-map" /><p className="detail-meta">{new Date(activity.started_at).toLocaleString()} <span>·</span> {activity.privacy} by default</p>
  </article></div>;
}
function Metric({ label, value }) { return <div className="metric"><span>{label}</span><strong>{value}</strong></div>; }
