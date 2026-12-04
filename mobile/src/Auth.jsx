import React, { useState } from "react";
import { api, messageFromError, tokens } from "./api";

export default function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState("login");
  const [values, setValues] = useState({ username: "", email: "", password: "", display_name: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const register = mode === "register";
  const change = (event) => setValues((current) => ({ ...current, [event.target.name]: event.target.value }));
  const submit = async (event) => {
    event.preventDefault(); setBusy(true); setError("");
    try {
      if (register) await api.post("/auth/register/", values);
      const { data } = await api.post("/auth/token/", { username: values.username, password: values.password });
      tokens.save(data);
      const profile = await api.get("/me/");
      onAuthenticated(profile.data);
    } catch (issue) { tokens.clear(); setError(messageFromError(issue)); }
    finally { setBusy(false); }
  };
  return <div className="auth-page">
    <section className="auth-art">
      <div className="brand"><span className="brand-mark">S</span><span>smart<span className="brand-light">rt</span></span></div>
      <div className="art-copy"><span className="eyebrow">MOVE WITH PURPOSE</span><h1>Every step<br />moves you forward.</h1><p>Train with clarity. Recover with intention. Find your rhythm.</p></div>
      <div className="art-orbit orbit-one"/><div className="art-orbit orbit-two"/><div className="art-foot">RUN · RECOVER · REPEAT</div>
    </section>
    <section className="auth-panel"><div className="auth-card">
      <div className="mobile-brand brand"><span className="brand-mark">S</span><span>smart<span className="brand-light">rt</span></span></div>
      <span className="eyebrow">YOUR TRAINING STARTS HERE</span>
      <h2>{register ? "Create your account" : "Welcome back"}</h2>
      <p className="muted">{register ? "Build a training rhythm that works for you." : "Sign in to pick up where your training left off."}</p>
      <form onSubmit={submit} className="form-stack">
        {register && <label>Display name<input name="display_name" value={values.display_name} onChange={change} placeholder="How should we greet you?" autoComplete="name" /></label>}
        <label>Username<input name="username" value={values.username} onChange={change} placeholder="Your username" required autoComplete="username" /></label>
        {register && <label>Email<input name="email" type="email" value={values.email} onChange={change} placeholder="you@example.com" required autoComplete="email" /></label>}
        <label>Password<input name="password" type="password" value={values.password} onChange={change} placeholder="At least 10 characters" minLength={register ? 10 : 1} required autoComplete={register ? "new-password" : "current-password"} /></label>
        {error && <div className="notice error" role="alert">{error}</div>}
        <button className="button primary full" disabled={busy}>{busy ? "Please wait…" : register ? "Create account" : "Sign in"}<span>↗</span></button>
      </form>
      <p className="switch-auth">{register ? "Already training with us?" : "New to Smart RT?"} <button className="text-button" onClick={() => { setMode(register ? "login" : "register"); setError(""); }}>{register ? "Sign in" : "Create an account"}</button></p>
      <p className="legal-note">Your profile and activity routes start private. You can adjust your preferences anytime.</p>
    </div></section>
  </div>;
}
