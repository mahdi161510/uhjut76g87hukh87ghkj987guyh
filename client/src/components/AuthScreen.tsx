import React, { useState } from 'react';
import {
  Gamepad2,
  Mail,
  Phone,
  Lock,
  User as UserIcon,
  ShieldCheck,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Zap,
  Download,
  Users,
  Server,
  Sparkles,
} from 'lucide-react';
import { AriaApiClient } from '../lib/api';
import { ServerInfo, User } from '../types';

interface AuthScreenProps {
  api: AriaApiClient;
  serverInfo: ServerInfo | null;
  onSuccess: (token: string, user: User) => void;
}

type Mode = 'login' | 'register' | 'reset';

export const AuthScreen: React.FC<AuthScreenProps> = ({
  api,
  serverInfo,
  onSuccess,
}) => {
  const [mode, setMode] = useState<Mode>('login');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Login
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // Register
  const [regUsername, setRegUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [emailCode, setEmailCode] = useState('');
  const [phoneCode, setPhoneCode] = useState('');
  const [emailSent, setEmailSent] = useState(false);
  const [phoneSent, setPhoneSent] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [sendingPhone, setSendingPhone] = useState(false);
  const [devOtpEmail, setDevOtpEmail] = useState<string | null>(null);
  const [devOtpPhone, setDevOtpPhone] = useState<string | null>(null);

  // Reset Password
  const [resetChannel, setResetChannel] = useState<'email' | 'phone'>('email');
  const [resetTarget, setResetTarget] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetNewPass, setResetNewPass] = useState('');
  const [devOtpReset, setDevOtpReset] = useState<string | null>(null);

  const clearFeedback = () => {
    setError(null);
    setSuccessMsg(null);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setLoading(true);
    try {
      const res = await api.login(identifier, password);
      onSuccess(res.token, res.user);
    } catch (err: any) {
      setError(err.message || 'Unable to sign in. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickDemo = async (role: 'admin' | 'player') => {
    if (!serverInfo?.demo_accounts) return;
    clearFeedback();
    setLoading(true);
    const creds = serverInfo.demo_accounts[role];
    try {
      const res = await api.login(creds.identifier, creds.password);
      onSuccess(res.token, res.user);
    } catch (err: any) {
      setError(err.message || 'Demo sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendEmailOtp = async () => {
    clearFeedback();
    if (!regEmail.trim() || !regEmail.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    setSendingEmail(true);
    try {
      const res = await api.sendOtp('email', regEmail.trim(), 'register');
      setEmailSent(true);
      setSuccessMsg(res.message);
      if (res.dev_otp) {
        setDevOtpEmail(res.dev_otp);
        setEmailCode(res.dev_otp);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSendingEmail(false);
    }
  };

  const handleSendPhoneOtp = async () => {
    clearFeedback();
    const digits = regPhone.replace(/\D/g, '');
    if (digits.length < 8) {
      setError('Please enter a valid phone number (e.g. +1 555 019 2834).');
      return;
    }
    setSendingPhone(true);
    try {
      const res = await api.sendOtp('phone', regPhone.trim(), 'register');
      setPhoneSent(true);
      setSuccessMsg(res.message);
      if (res.dev_otp) {
        setDevOtpPhone(res.dev_otp);
        setPhoneCode(res.dev_otp);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSendingPhone(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    if (!emailSent || !phoneSent) {
      setError('Please send and enter both your Email and SMS verification codes.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.register({
        username: regUsername.trim(),
        password: regPassword,
        email: regEmail.trim(),
        phone: regPhone.trim(),
        email_code: emailCode.trim(),
        phone_code: phoneCode.trim(),
      });
      onSuccess(res.token, res.user);
    } catch (err: any) {
      setError(err.message || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendResetOtp = async () => {
    clearFeedback();
    if (!resetTarget.trim()) {
      setError('Please enter your email address or phone number.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.sendOtp(resetChannel, resetTarget.trim(), 'reset');
      setSuccessMsg(res.message);
      if (res.dev_otp) {
        setDevOtpReset(res.dev_otp);
        setResetCode(res.dev_otp);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setLoading(true);
    try {
      const res = await api.resetPassword({
        channel: resetChannel,
        target: resetTarget.trim(),
        code: resetCode.trim(),
        new_password: resetNewPass,
      });
      setSuccessMsg(res.message);
      setMode('login');
      setIdentifier(resetTarget.trim());
      setPassword(resetNewPass);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 relative overflow-y-auto flex items-center justify-center p-5 sm:p-10">
      {/* Atmospheric Backdrop */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <img
          src="/covers/neon-drift.jpg"
          alt=""
          className="w-full h-full object-cover opacity-[0.15] scale-105 blur-[2px]"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#050811] via-[#070d1b]/95 to-[#0b1328]/90" />
        <div className="absolute -top-28 left-1/4 w-[420px] h-[420px] bg-cyan-500/15 rounded-full blur-[130px]" />
        <div className="absolute -bottom-28 right-1/4 w-[420px] h-[420px] bg-indigo-500/15 rounded-full blur-[130px]" />
      </div>

      <div className="relative z-10 w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Brand & Highlights Column */}
        <div className="lg:col-span-5 space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-cyan-500/10 border border-cyan-400/25 text-cyan-300 text-[11px] font-semibold uppercase tracking-[0.12em]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Rust + Tauri v2 · Self-Hosted VPS</span>
          </div>

          <div className="space-y-3">
            <h1 className="text-3xl sm:text-[38px] font-extrabold leading-[1.12] tracking-tight text-white">
              Your Free PC <br />
              <span className="bg-gradient-to-r from-cyan-300 via-sky-200 to-indigo-300 bg-clip-text text-transparent">
                Gaming Launcher
              </span>
            </h1>
            <p className="text-slate-400 text-sm leading-relaxed max-w-md">
              Sign in to browse the free catalog, install verified Windows executables directly from your VPS, and see what friends are playing in real time.
            </p>
          </div>

          <div className="space-y-2.5 pt-1">
            {[
              {
                icon: <Download className="w-4 h-4 text-cyan-300" />,
                title: '100% Free Game Library',
                desc: 'Instant EXE & ZIP installs delivered straight from your private VPS.',
              },
              {
                icon: <Users className="w-4 h-4 text-emerald-300" />,
                title: 'Live Friends & In-Game Presence',
                desc: 'Real-time WebSocket presence shows every friend’s active game and session.',
              },
              {
                icon: <ShieldCheck className="w-4 h-4 text-indigo-300" />,
                title: 'Verified Email & Phone OTP',
                desc: 'Two-channel 6-digit verification over SMTP and SMS with Argon2id security.',
              },
              {
                icon: <Server className="w-4 h-4 text-amber-300" />,
                title: 'Admin-Published Releases',
                desc: 'Exclusive Admin Studio to upload .exe builds and manage the launcher catalog.',
              },
            ].map((item, idx) => (
              <div
                key={idx}
                className="glass-panel rounded-2xl p-3.5 flex items-center gap-3.5"
              >
                <div className="w-9 h-9 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center shrink-0">
                  {item.icon}
                </div>
                <div>
                  <div className="text-xs font-bold text-white">{item.title}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{item.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Auth Card */}
        <div className="lg:col-span-7">
          <div className="glass-panel rounded-3xl p-6 sm:p-8 shadow-2xl border border-white/[0.12]">
            <div className="flex items-center justify-between mb-5">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-cyan-400">
                  AriaPlay Account
                </div>
                <h2 className="text-xl font-extrabold text-white mt-0.5">
                  {mode === 'login'
                    ? 'Sign In to Your Account'
                    : mode === 'register'
                    ? 'Create a Verified Account'
                    : 'Reset Your Password'}
                </h2>
              </div>
              <div className="w-10 h-10 rounded-2xl bg-cyan-500/10 border border-cyan-400/25 flex items-center justify-center text-cyan-300">
                <Gamepad2 className="w-5 h-5" />
              </div>
            </div>

            {/* Mode Selector */}
            <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-black/40 border border-white/[0.06] mb-5">
              {(['login', 'register', 'reset'] as Mode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setMode(m);
                    clearFeedback();
                  }}
                  className={`py-2.5 px-3 rounded-xl text-xs font-semibold transition ${
                    mode === m
                      ? 'bg-gradient-to-r from-cyan-500 to-indigo-500 text-white shadow-glow'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {m === 'login'
                    ? 'Sign In'
                    : m === 'register'
                    ? 'Create Account'
                    : 'Reset Password'}
                </button>
              ))}
            </div>

            {error && (
              <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs font-medium">
                {error}
              </div>
            )}
            {successMsg && (
              <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-200 text-xs font-medium flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            {/* SIGN IN */}
            {mode === 'login' && (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                    Username, Email, or Phone
                  </label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-slate-500 absolute top-1/2 -translate-y-1/2 left-3.5" />
                    <input
                      type="text"
                      required
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="Enter your username or email"
                      className="w-full bg-slate-950/75 border border-white/10 focus:border-cyan-400/60 rounded-xl py-2.5 pl-10 pr-4 text-sm text-white placeholder:text-slate-600 outline-none transition"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-500 absolute top-1/2 -translate-y-1/2 left-3.5" />
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full bg-slate-950/75 border border-white/10 focus:border-cyan-400/60 rounded-xl py-2.5 pl-10 pr-4 text-sm text-white placeholder:text-slate-600 outline-none transition"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 rounded-xl font-bold text-sm bg-gradient-to-r from-cyan-500 to-indigo-500 hover:from-cyan-400 hover:to-indigo-400 active:scale-[0.99] text-white shadow-glow transition flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <span>{loading ? 'Signing in...' : 'Sign In to Launcher'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                {serverInfo?.demo_accounts && (
                  <div className="pt-4 mt-4 border-t border-white/[0.07] space-y-2.5">
                    <div className="text-[11px] text-slate-400 text-center">
                      Instant preview access with pre-seeded demo accounts:
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => handleQuickDemo('player')}
                        className="py-2.5 px-3.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-cyan-500/25 text-cyan-200 text-xs font-semibold flex items-center justify-center gap-2 transition"
                      >
                        <Gamepad2 className="w-4 h-4 text-cyan-400" />
                        <span>Continue as Player</span>
                      </button>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => handleQuickDemo('admin')}
                        className="py-2.5 px-3.5 rounded-xl bg-indigo-950/70 hover:bg-indigo-900/70 border border-indigo-400/35 text-indigo-200 text-xs font-semibold flex items-center justify-center gap-2 transition"
                      >
                        <ShieldCheck className="w-4 h-4 text-indigo-400" />
                        <span>Continue as Admin</span>
                      </button>
                    </div>
                  </div>
                )}
              </form>
            )}

            {/* REGISTER WITH EMAIL + PHONE OTP */}
            {mode === 'register' && (
              <form onSubmit={handleRegister} className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                      Username
                    </label>
                    <div className="relative">
                      <UserIcon className="w-4 h-4 text-slate-500 absolute top-1/2 -translate-y-1/2 left-3" />
                      <input
                        type="text"
                        required
                        minLength={3}
                        value={regUsername}
                        onChange={(e) => setRegUsername(e.target.value)}
                        placeholder="e.g. alex_gamer"
                        className="w-full bg-slate-950/75 border border-white/10 focus:border-cyan-400/60 rounded-xl py-2 pl-9 pr-3 text-sm text-white placeholder:text-slate-600 outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                      Password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-500 absolute top-1/2 -translate-y-1/2 left-3" />
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Min. 6 characters"
                        className="w-full bg-slate-950/75 border border-white/10 focus:border-cyan-400/60 rounded-xl py-2 pl-9 pr-3 text-sm text-white placeholder:text-slate-600 outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Email OTP Section */}
                <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/[0.07] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-cyan-200 flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Email Verification</span>
                    </label>
                    {emailSent && (
                      <span className="text-[10px] font-semibold text-emerald-300 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Code Sent
                      </span>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="email"
                      required
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="you@domain.com"
                      className="flex-1 bg-slate-950/75 border border-white/10 focus:border-cyan-400/60 rounded-xl py-2 px-3 text-sm text-white placeholder:text-slate-600 outline-none"
                    />
                    <button
                      type="button"
                      disabled={sendingEmail}
                      onClick={handleSendEmailOtp}
                      className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-400/30 shrink-0 transition"
                    >
                      {sendingEmail ? 'Sending...' : emailSent ? 'Resend Code' : 'Send Code'}
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      required
                      maxLength={6}
                      value={emailCode}
                      onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, ''))}
                      placeholder="6-digit Email Code"
                      className="flex-1 bg-slate-950/75 border border-white/10 focus:border-cyan-400/60 rounded-xl py-2 px-3 text-sm tracking-[0.22em] text-center font-bold text-cyan-300 placeholder:tracking-normal placeholder:font-normal placeholder:text-slate-600 outline-none"
                    />
                    {devOtpEmail && (
                      <span className="text-[11px] px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-400/30 shrink-0 tabular-nums">
                        Dev OTP: <strong>{devOtpEmail}</strong>
                      </span>
                    )}
                  </div>
                </div>

                {/* Phone SMS OTP Section */}
                <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/[0.07] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-indigo-200 flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Phone SMS Verification</span>
                    </label>
                    {phoneSent && (
                      <span className="text-[10px] font-semibold text-emerald-300 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Code Sent
                      </span>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="tel"
                      required
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      placeholder="+1 555 019 2834"
                      className="flex-1 bg-slate-950/75 border border-white/10 focus:border-indigo-400/60 rounded-xl py-2 px-3 text-sm text-white placeholder:text-slate-600 outline-none"
                    />
                    <button
                      type="button"
                      disabled={sendingPhone}
                      onClick={handleSendPhoneOtp}
                      className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-200 border border-indigo-400/30 shrink-0 transition"
                    >
                      {sendingPhone ? 'Sending...' : phoneSent ? 'Resend SMS' : 'Send SMS'}
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      required
                      maxLength={6}
                      value={phoneCode}
                      onChange={(e) => setPhoneCode(e.target.value.replace(/\D/g, ''))}
                      placeholder="6-digit SMS Code"
                      className="flex-1 bg-slate-950/75 border border-white/10 focus:border-indigo-400/60 rounded-xl py-2 px-3 text-sm tracking-[0.22em] text-center font-bold text-indigo-300 placeholder:tracking-normal placeholder:font-normal placeholder:text-slate-600 outline-none"
                    />
                    {devOtpPhone && (
                      <span className="text-[11px] px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-400/30 shrink-0 tabular-nums">
                        Dev OTP: <strong>{devOtpPhone}</strong>
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 rounded-xl font-bold text-sm bg-gradient-to-r from-cyan-500 to-indigo-500 hover:from-cyan-400 hover:to-indigo-400 text-white shadow-glow transition disabled:opacity-50"
                >
                  {loading ? 'Creating Account...' : 'Verify & Create Account'}
                </button>
              </form>
            )}

            {/* RESET PASSWORD */}
            {mode === 'reset' && (
              <form onSubmit={handleResetSubmit} className="space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setResetChannel('email')}
                    className={`py-2 rounded-xl text-xs font-semibold border transition ${
                      resetChannel === 'email'
                        ? 'bg-cyan-500/20 border-cyan-400/40 text-cyan-200'
                        : 'bg-slate-900/60 border-white/10 text-slate-400'
                    }`}
                  >
                    Via Email
                  </button>
                  <button
                    type="button"
                    onClick={() => setResetChannel('phone')}
                    className={`py-2 rounded-xl text-xs font-semibold border transition ${
                      resetChannel === 'phone'
                        ? 'bg-indigo-500/20 border-indigo-400/40 text-indigo-200'
                        : 'bg-slate-900/60 border-white/10 text-slate-400'
                    }`}
                  >
                    Via Phone SMS
                  </button>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={resetTarget}
                    onChange={(e) => setResetTarget(e.target.value)}
                    placeholder={resetChannel === 'email' ? 'you@domain.com' : '+1 555 019 2834'}
                    className="flex-1 bg-slate-950/75 border border-white/10 focus:border-cyan-400/60 rounded-xl py-2.5 px-3.5 text-sm text-white placeholder:text-slate-600 outline-none"
                  />
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleSendResetOtp}
                    className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/15 text-white shrink-0"
                  >
                    Send Code
                  </button>
                </div>

                {devOtpReset && (
                  <div className="text-xs px-3 py-2 rounded-xl bg-amber-500/15 text-amber-300 border border-amber-400/30 tabular-nums">
                    Dev OTP Code: <strong>{devOtpReset}</strong>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-500 absolute top-1/2 -translate-y-1/2 left-3.5" />
                    <input
                      type="text"
                      required
                      maxLength={6}
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value.replace(/\D/g, ''))}
                      placeholder="6-digit Code"
                      className="w-full bg-slate-950/75 border border-white/10 focus:border-cyan-400/60 rounded-xl py-2.5 pl-10 pr-3 text-sm text-white outline-none"
                    />
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-500 absolute top-1/2 -translate-y-1/2 left-3.5" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={resetNewPass}
                      onChange={(e) => setResetNewPass(e.target.value)}
                      placeholder="New Password"
                      className="w-full bg-slate-950/75 border border-white/10 focus:border-cyan-400/60 rounded-xl py-2.5 pl-10 pr-3 text-sm text-white outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 rounded-xl font-bold text-sm bg-gradient-to-r from-cyan-500 to-indigo-500 text-white shadow-glow transition"
                >
                  Update Password
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
