import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { createClient } from "@/lib/client";

const supabase = createClient();

export default function Auth() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);

 useEffect(() => {
  async function checkUser() {
    const { data: { session } } = await supabase.auth.getSession();
    const isGuest = localStorage.getItem("guest") === "true";
    if (session || isGuest) {
      navigate("/dashboard", { replace: true });
    } else {
      setChecking(false);
    }
  }
  checkUser();
}, [navigate]);

  async function signInWithGoogle() {
    setLoading("google");
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/dashboard` },
    });
    if (error) { console.error(error); setLoading(null); }
  }

  async function signInWithGithub() {
    setLoading("github");
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "github",
      options: { redirectTo: `${window.location.origin}/dashboard` },
    });
    if (error) { console.error(error); setLoading(null); }
  }

  function continueAsGuest() {
    setLoading("guest");
    localStorage.setItem("guest", "true");
    navigate("/dashboard", { replace: true });
  }

  if (checking) {
    return (
      <div style={{ minHeight: "100vh", background: "#0c0c0e", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ width: 20, height: 20, border: "1.5px solid #1e1e28", borderTopColor: "#7c7cff", borderRadius: "50%", animation: "spin 0.7s linear infinite" }} />
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Inter:wght@300;400;500&display=swap');

        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

        html, body, #root { height: 100%; }

        .auth-root {
          min-height: 100vh;
          background: #0c0c0e;
          display: grid;
          grid-template-columns: 1fr 1fr;
          font-family: 'Inter', sans-serif;
          color: #e8e8e6;
        }

        .auth-left {
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          padding: 48px 56px;
          border-right: 1px solid #1a1a1f;
          position: relative;
          overflow: hidden;
        }

        .auth-left::after {
          content: '';
          position: absolute;
          bottom: 120px;
          left: -40px;
          width: 120%;
          height: 1px;
          background: linear-gradient(90deg, transparent, #2a2a35 30%, #3d3d52 60%, transparent);
          transform: rotate(-8deg);
          pointer-events: none;
        }

        .auth-logo {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .auth-logo-mark {
          width: 28px;
          height: 28px;
          border: 1px solid #2a2a35;
          border-radius: 6px;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .auth-logo-mark svg {
          width: 14px;
          height: 14px;
          stroke: #7c7cff;
          fill: none;
          stroke-width: 1.8;
          stroke-linecap: round;
          stroke-linejoin: round;
        }

        .auth-logo-text {
          font-size: 15px;
          font-weight: 500;
          color: #e8e8e6;
          letter-spacing: 0.2px;
        }

        .auth-hero {
          padding-bottom: 80px;
        }

        .auth-eyebrow {
          font-size: 11px;
          font-weight: 400;
          color: #3d3d52;
          letter-spacing: 2px;
          text-transform: uppercase;
          margin-bottom: 20px;
        }

        .auth-headline {
          font-family: 'Instrument Serif', serif;
          font-size: 52px;
          font-weight: 400;
          line-height: 1.1;
          color: #e8e8e6;
          letter-spacing: -1px;
        }

        .auth-headline em {
          font-style: italic;
          color: #7c7cff;
        }

        .auth-tagline {
          margin-top: 20px;
          font-size: 14px;
          font-weight: 300;
          color: #42424e;
          line-height: 1.7;
          max-width: 320px;
        }

        .auth-footnote {
          font-size: 12px;
          color: #2a2a35;
        }

        .auth-right {
          display: flex;
          flex-direction: column;
          justify-content: center;
          padding: 48px 64px;
        }

        .auth-form-header {
          margin-bottom: 40px;
        }

        .auth-form-title {
          font-size: 22px;
          font-weight: 400;
          color: #e8e8e6;
          letter-spacing: -0.3px;
          margin-bottom: 8px;
        }

        .auth-form-sub {
          font-size: 13px;
          font-weight: 300;
          color: #3d3d52;
          line-height: 1.6;
        }

        .auth-btn-group {
          display: flex;
          flex-direction: column;
          gap: 10px;
          margin-bottom: 32px;
        }

        .auth-btn {
          width: 100%;
          padding: 12px 20px;
          background: #111116;
          border: 1px solid #1e1e28;
          border-radius: 8px;
          font-family: 'Inter', sans-serif;
          font-size: 14px;
          font-weight: 400;
          color: #9898a8;
          cursor: pointer;
          display: flex;
          align-items: center;
          gap: 12px;
          transition: border-color 0.15s, color 0.15s, background 0.15s;
        }

        .auth-btn:hover:not(:disabled) {
          border-color: #2e2e3e;
          color: #c8c8d8;
          background: #141419;
        }

        .auth-btn:disabled {
          opacity: 0.4;
          cursor: not-allowed;
        }

        .auth-btn-icon {
          width: 18px;
          height: 18px;
          flex-shrink: 0;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .auth-btn-label {
          flex: 1;
        }

        .auth-divider {
          display: flex;
          align-items: center;
          gap: 16px;
          margin-bottom: 20px;
        }

        .auth-divider-line {
          flex: 1;
          height: 1px;
          background: #1a1a1f;
        }

        .auth-divider-text {
          font-size: 11px;
          color: #2a2a35;
          letter-spacing: 1px;
          text-transform: uppercase;
        }

        .auth-guest-btn {
          width: 100%;
          padding: 10px 20px;
          background: transparent;
          border: none;
          font-family: 'Inter', sans-serif;
          font-size: 13px;
          font-weight: 300;
          color: #2e2e3e;
          cursor: pointer;
          transition: color 0.15s;
          text-align: center;
        }

        .auth-guest-btn:hover:not(:disabled) {
          color: #52526a;
        }

        .auth-guest-btn:disabled {
          opacity: 0.4;
          cursor: not-allowed;
        }

        .auth-terms {
          margin-top: 40px;
          font-size: 11px;
          color: #222228;
          line-height: 1.7;
        }

        .spinner {
          width: 13px;
          height: 13px;
          border: 1.5px solid #2a2a35;
          border-top-color: #7c7cff;
          border-radius: 50%;
          animation: spin 0.7s linear infinite;
          flex-shrink: 0;
        }

        @keyframes spin { to { transform: rotate(360deg); } }

        @media (max-width: 768px) {
          .auth-root { grid-template-columns: 1fr; }
          .auth-left { display: none; }
          .auth-right { padding: 48px 32px; }
        }
      `}</style>

      <div className="auth-root">

        <div className="auth-left">
          <div className="auth-logo">
            <div className="auth-logo-mark">
              <svg viewBox="0 0 14 14">
                <polyline points="1,7 5,3 9,7 13,3" />
                <polyline points="1,11 5,7 9,11 13,7" />
              </svg>
            </div>
            <span className="auth-logo-text">Friday</span>
          </div>

          <div className="auth-hero">
            <p className="auth-eyebrow">AI Search</p>
            <h1 className="auth-headline">
              Ask anything.<br />
              Find <em>everything.</em>
            </h1>
            <p className="auth-tagline">
              Friday searches the web in real time and synthesizes what matters — no tabs, no noise.
            </p>
          </div>

          <p className="auth-footnote">© 2025 Friday AI</p>
        </div>

        <div className="auth-right">
          <div className="auth-form-header">
            <h2 className="auth-form-title">Sign in to continue</h2>
            <p className="auth-form-sub">
              Your searches and history are saved across sessions.
            </p>
          </div>

          <div className="auth-btn-group">
            <button className="auth-btn" onClick={signInWithGoogle} disabled={loading !== null}>
              <span className="auth-btn-icon">
                {loading === "google" ? <span className="spinner" /> : (
                  <svg width="18" height="18" viewBox="0 0 24 24">
                    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                  </svg>
                )}
              </span>
              <span className="auth-btn-label">Continue with Google</span>
            </button>

            <button className="auth-btn" onClick={signInWithGithub} disabled={loading !== null}>
              <span className="auth-btn-icon">
                {loading === "github" ? <span className="spinner" /> : (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="#9898a8">
                    <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"/>
                  </svg>
                )}
              </span>
              <span className="auth-btn-label">Continue with GitHub</span>
            </button>
          </div>

          <div className="auth-divider">
            <div className="auth-divider-line" />
            <span className="auth-divider-text">or</span>
            <div className="auth-divider-line" />
          </div>

          <button className="auth-guest-btn" onClick={continueAsGuest} disabled={loading !== null}>
            {loading === "guest" ? (
              <span className="spinner" style={{ display: "inline-block", verticalAlign: "middle", marginRight: 8 }} />
            ) : null}
            Continue without an account
          </button>

          <p className="auth-terms">
            By signing in you agree to our Terms of Service.<br />
            Guest sessions are temporary and don't save history.
          </p>
        </div>

      </div>
    </>
  );
}