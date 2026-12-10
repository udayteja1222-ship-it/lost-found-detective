import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, ExternalLink, LogIn, Mail, Shield, UserPlus, X } from 'lucide-react';
import {
  registerWithEmail,
  requestPasswordReset,
  signInWithEmail,
  signInWithGoogle,
} from '../lib/firebase.ts';
import firebaseConfig from '../../firebase-applet-config.json';
import type { UserRole } from '../types/detective.ts';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (requestedRole: UserRole) => void;
}

const FIREBASE_AUTH_PROVIDERS_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`;

export const AuthModal: React.FC<AuthModalProps> = ({ open, onClose, onSuccess }) => {
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<'student' | 'faculty' | 'staff'>('student');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [needsProviderEnable, setNeedsProviderEnable] = useState(false);
  const [infoMsg, setInfoMsg] = useState('');

  if (!open) return null;

  const switchMode = (nextMode: 'login' | 'register' | 'forgot') => {
    setMode(nextMode);
    setErrorMsg('');
    setInfoMsg('');
    setNeedsProviderEnable(false);
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setInfoMsg('');
    setNeedsProviderEnable(false);
    setLoading(true);
    try {
      await signInWithGoogle();
      onSuccess(role);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in could not be completed.';
      if (msg.includes('popup-closed-by-user')) {
        setErrorMsg('Google sign-in window was closed before completing sign-in.');
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setNeedsProviderEnable(false);
    setLoading(true);
    try {
      if (mode === 'forgot') {
        if (!email.trim()) throw new Error('Enter your campus email address.');
        await requestPasswordReset(email.trim());
        setInfoMsg('Password reset instructions have been sent to your email.');
      } else if (mode === 'register') {
        if (!displayName.trim() || !email.trim() || password.length < 6) {
          throw new Error('Provide your full name, valid email, and a 6+ character password.');
        }
        await registerWithEmail(email.trim(), password, displayName.trim());
        setInfoMsg(
          'Account created. Please check your inbox and click the verification link before posting reports.',
        );
        onSuccess(role);
      } else {
        if (!email.trim() || !password) {
          throw new Error('Enter both your email and password.');
        }
        await signInWithEmail(email.trim(), password);
        onSuccess(role);
        onClose();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      if (msg.includes('operation-not-allowed')) {
        setNeedsProviderEnable(true);
        setErrorMsg(
          'Email/Password sign-in is currently disabled in Firebase Console for this project.',
        );
      } else if (msg.includes('invalid-credential') || msg.includes('wrong-password')) {
        setErrorMsg('Invalid email or password. Try again or reset your password.');
      } else if (msg.includes('email-already-in-use')) {
        setErrorMsg('An account with this email already exists. Switch to Sign In.');
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#0B1120] p-7 shadow-2xl space-y-5 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="auth-modal-title" className="text-xl font-bold text-white">
              {mode === 'login'
                ? 'Sign in to Your Account'
                : mode === 'register'
                  ? 'Create Campus Account'
                  : 'Reset Account Password'}
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Sign in with Google or your campus email and password.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#060913] border border-slate-800">
          <button
            type="button"
            onClick={() => switchMode('login')}
            className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
              mode === 'login' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => switchMode('register')}
            className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
              mode === 'register' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Register
          </button>
          <button
            type="button"
            onClick={() => switchMode('forgot')}
            className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
              mode === 'forgot' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Reset
          </button>
        </div>

        {/* Role Selector (applies to new Google or Email accounts) */}
        {mode !== 'forgot' && (
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Account Role (for new sign-ups)
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as 'student' | 'faculty' | 'staff')}
              className="w-full px-3.5 py-2 rounded-xl bg-[#060913] border border-slate-800 text-xs text-white focus:outline-none focus:border-blue-500"
            >
              <option value="student">Student</option>
              <option value="faculty">Faculty</option>
              <option value="staff">Campus Staff</option>
            </select>
          </div>
        )}

        {/* Google Auth Button */}
        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={loading}
          className="w-full flex items-center justify-center gap-3 px-4 py-3 rounded-xl bg-white text-slate-900 hover:bg-slate-100 font-semibold text-sm transition-colors disabled:opacity-60"
        >
          <Shield className="w-4 h-4 text-blue-600" />
          Sign in with Google
        </button>

        <div className="flex items-center gap-3 text-xs text-slate-500">
          <div className="flex-1 h-px bg-slate-800" />
          <span>or sign in with email &amp; password</span>
          <div className="flex-1 h-px bg-slate-800" />
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-3.5 text-xs text-rose-200 space-y-2">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
            {needsProviderEnable && (
              <div className="pt-2 border-t border-rose-500/20 space-y-1.5 text-rose-100">
                <p className="font-semibold">How to enable Email/Password accounts:</p>
                <ol className="list-decimal list-inside space-y-1 text-[11px] text-rose-200/90">
                  <li>Open Firebase Authentication Providers for this project.</li>
                  <li>Click <strong>Add new provider</strong> &rarr; <strong>Email/Password</strong>.</li>
                  <li>Toggle <strong>Enable</strong> ON and click <strong>Save</strong>.</li>
                </ol>
                <a
                  href={FIREBASE_AUTH_PROVIDERS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 mt-1 text-cyan-300 hover:text-cyan-200 font-semibold underline"
                >
                  Open Firebase Auth Providers
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
          </div>
        )}

        {infoMsg && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/30 p-3 text-xs text-emerald-200 flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>{infoMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'register' && (
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Full Name
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Alex Rivera"
                required
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-slate-800 text-sm text-white focus:outline-none focus:border-blue-500"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Campus Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@university.edu"
              required
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-slate-800 text-sm text-white focus:outline-none focus:border-blue-500"
            />
          </div>

          {mode !== 'forgot' && (
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#060913] border border-slate-800 text-sm text-white focus:outline-none focus:border-blue-500"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-sm font-semibold text-white transition-all disabled:opacity-60"
          >
            {mode === 'login' ? (
              <LogIn className="w-4 h-4" />
            ) : mode === 'register' ? (
              <UserPlus className="w-4 h-4" />
            ) : (
              <Mail className="w-4 h-4" />
            )}
            {loading
              ? 'Please wait...'
              : mode === 'login'
                ? 'Sign In with Email'
                : mode === 'register'
                  ? 'Register & Verify Email'
                  : 'Send Reset Link'}
          </button>
        </form>
      </div>
    </div>
  );
};
