import React, { useState } from 'react';
import { loginAdmin } from '../services/api';

export default function AdminLoginPage({ onLogin }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await loginAdmin(username.trim(), password);
      onLogin();
    } catch (err) {
      setError(err.message || 'That admin ID or password is not correct.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="login-page admin-login-page">
      <section className="login-panel admin-login-panel" aria-labelledby="admin-login-title">
        <div className="login-brand-mark admin-brand-mark"><i className="fa-solid fa-shield-halved"></i></div>
        <p className="login-eyebrow">Restricted workspace</p>
        <h1 id="admin-login-title">Admin console</h1>
        <p className="login-subtitle">Sign in with your administrator credentials to manage directory data.</p>

        <form className="login-form" onSubmit={submit}>
          <label htmlFor="admin-username">Admin Email</label>
          <div className="login-input-wrap">
            <i className="fa-solid fa-user-shield"></i>
            <input
              id="admin-username"
              type="email"
              value={username}
              onChange={event => setUsername(event.target.value)}
              placeholder="Enter admin email"
              autoComplete="username"
              required
            />
          </div>
          <label htmlFor="admin-password">Password</label>
          <div className="login-input-wrap">
            <i className="fa-solid fa-key"></i>
            <input
              id="admin-password"
              type="password"
              value={password}
              onChange={event => setPassword(event.target.value)}
              placeholder="Enter admin password"
              autoComplete="current-password"
              required
            />
          </div>
          {error && <p className="login-error" role="alert">{error}</p>}
          <button type="submit" className="login-submit admin-login-submit" disabled={busy}>
            <span>{busy ? 'Signing in...' : 'Enter admin console'}</span>
            <i className="fa-solid fa-arrow-right"></i>
          </button>
        </form>

        <a className="back-to-directory" href="/"><i className="fa-solid fa-arrow-left"></i> Back to directory login</a>
      </section>
    </main>
  );
}
