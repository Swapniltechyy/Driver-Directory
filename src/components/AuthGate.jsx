import React, { useState } from 'react';
import {
  LogIn,
  UserPlus,
  Lock,
  Mail,
  User,
  Eye,
  EyeOff,
  Shield,
  ArrowLeft,
} from 'lucide-react';
import { loginAdmin, loginUser, registerUser } from '../utils/auth';

export function AuthGate({ mode = 'user', onAuthSuccess, onBackToDirectory }) {
  const isAdminMode = mode === 'admin';
  const [isSignUp, setIsSignUp] = useState(false);
  const [name, setName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      if (isAdminMode) {
        const result = await loginAdmin({ identifier, password });
        if (!result.ok) {
          setError(result.error);
          return;
        }
        onAuthSuccess(result.session);
        return;
      }

      if (isSignUp) {
        const result = await registerUser({ name, email: identifier, password });
        if (!result.ok) {
          setError(result.error);
          return;
        }
        onAuthSuccess(result.session);
        return;
      }

      const result = await loginUser({ email: identifier, password });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onAuthSuccess(result.session);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="auth-page">
      <div className="auth-card">
        <div className="auth-brand">
          <img src="/logo.jpg" alt="PlanMyTour logo" className="auth-logo-img" />
          <div className="auth-heading">
            <span className="auth-eyebrow">
              {isAdminMode ? (
                <>
                  <Shield size={13} /> ADMIN CONSOLE
                </>
              ) : (
                'DRIVER DIRECTORY'
              )}
            </span>
            {isAdminMode && <h1>Admin Sign In</h1>}
            <p>
              {isAdminMode
                ? 'Authorized administrators only. Manage records and Excel imports.'
                : isSignUp
                  ? 'Create an account to access the Driver Directory.'
                  : 'Sign in to access the Driver Directory.'}
            </p>
          </div>
        </div>

        {error && (
          <div className="notice-bar" style={{ marginBottom: 0 }}>
            <span>{error}</span>
          </div>
        )}

        <form className="auth-form" onSubmit={handleSubmit}>
          {!isAdminMode && isSignUp && (
            <div className="form-group">
              <label className="form-label" htmlFor="auth-name">
                Full Name
              </label>
              <div className="input-with-icon">
                <span className="input-icon">
                  <User size={16} />
                </span>
                <input
                  id="auth-name"
                  className="control has-icon"
                  type="text"
                  placeholder="Enter your full name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
            </div>
          )}

          <div className="form-group">
            <label className="form-label" htmlFor="auth-identifier">
              {isAdminMode ? 'Admin Username or Email' : 'Email Address'}
            </label>
            <div className="input-with-icon">
              <span className="input-icon">
                <Mail size={16} />
              </span>
              <input
                id="auth-identifier"
                className="control has-icon"
                type={isAdminMode ? 'text' : 'email'}
                placeholder={isAdminMode ? 'admin or admin@planmytour.com' : 'you@example.com'}
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                autoFocus
                required
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="auth-password">
              Password
            </label>
            <div className="input-with-icon">
              <span className="input-icon">
                <Lock size={16} />
              </span>
              <input
                id="auth-password"
                className="control has-icon"
                style={{ paddingRight: 42 }}
                type={showPassword ? 'text' : 'password'}
                placeholder={isSignUp ? 'Minimum 6 characters' : 'Enter password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <button
                type="button"
                className="auth-eye-btn"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ height: 44, marginTop: 4 }}
            disabled={submitting}
          >
            {isAdminMode ? (
              <>
                <Shield size={16} /> {submitting ? 'Signing in...' : 'Sign In to Admin Panel'}
              </>
            ) : isSignUp ? (
              <>
                <UserPlus size={16} /> {submitting ? 'Creating account...' : 'Create Account'}
              </>
            ) : (
              <>
                <LogIn size={16} /> {submitting ? 'Signing in...' : 'Sign In'}
              </>
            )}
          </button>

          {!isAdminMode && (
            <button
              type="button"
              className="btn btn-secondary"
              style={{ height: 42 }}
              onClick={() => {
                setIsSignUp((prev) => !prev);
                setError('');
              }}
            >
              {isSignUp ? (
                <>
                  <ArrowLeft size={15} /> Back to Sign In
                </>
              ) : (
                <>
                  <UserPlus size={15} /> Sign Up
                </>
              )}
            </button>
          )}
        </form>

        {isAdminMode && onBackToDirectory && (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            style={{ width: '100%' }}
            onClick={onBackToDirectory}
          >
            <ArrowLeft size={15} /> Back to User View
          </button>
        )}
      </div>
    </main>
  );
}
