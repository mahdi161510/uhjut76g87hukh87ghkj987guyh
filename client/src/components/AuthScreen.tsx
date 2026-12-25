import React, { useState } from 'react';
import {
  Gamepad2,
  Mail,
  Phone,
  Lock,
  User as UserIcon,
  ShieldCheck,
  Sparkles,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Zap,
} from 'lucide-react';
import { AriaApiClient } from '../lib/api';
import { Language, ServerInfo, User } from '../types';
import { t } from '../i18n';

interface AuthScreenProps {
  api: AriaApiClient;
  lang: Language;
  serverInfo: ServerInfo | null;
  onSuccess: (token: string, user: User) => void;
}

type Mode = 'login' | 'register' | 'reset';

export const AuthScreen: React.FC<AuthScreenProps> = ({
  api,
  lang,
  serverInfo,
  onSuccess,
}) => {
  const tr = t(lang);
  const [mode, setMode] = useState<Mode>('login');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Login form
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // Register form (with Email + Phone OTP!)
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

  // Reset password form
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
      setError(err.message || 'خطا در ورود');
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
      setError(err.message || 'خطا در ورود دمو');
    } finally {
      setLoading(false);
    }
  };

  const handleSendEmailOtp = async () => {
    clearFeedback();
    if (!regEmail.trim() || !regEmail.includes('@')) {
      setError(lang === 'fa' ? 'لطفاً یک ایمیل معتبر وارد کنید' : 'Please enter a valid email');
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
      setError(lang === 'fa' ? 'لطفاً شماره تلفن معتبر وارد کنید (مثلاً 09123456789)' : 'Enter a valid phone number');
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
      setError(
        lang === 'fa'
          ? 'لطفاً ابتدا کد تایید ایمیل و کد پیامک شماره موبایل را دریافت کنید'
          : 'Please request both Email and SMS verification codes first'
      );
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
      setError(err.message || 'خطا در ثبت‌نام');
    } finally {
      setLoading(false);
    }
  };

  const handleSendResetOtp = async () => {
    clearFeedback();
    if (!resetTarget.trim()) {
      setError(lang === 'fa' ? 'ایمیل یا شماره موبایل را وارد کنید' : 'Enter email or phone');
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
    <div className="flex-1 relative overflow-y-auto flex items-center justify-center p-4 sm:p-8">
      {/* Ambient background glow & subtle game art backdrop */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <img
          src="/covers/neon-drift.jpg"
          alt=""
          className="w-full h-full object-cover opacity-[0.14] scale-105 blur-[2px]"
        />
        <div className="absolute inset-0 bg-gradient-to-tr from-[#050811] via-[#070d1c]/95 to-[#0a1328]/85" />
        <div className="absolute -top-24 right-1/4 w-96 h-96 bg-cyan-500/15 rounded-full blur-[110px]" />
        <div className="absolute -bottom-24 left-1/4 w-96 h-96 bg-indigo-500/15 rounded-full blur-[110px]" />
      </div>

      <div className="relative z-10 w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Left/Brand Showcase */}
        <div className="lg:col-span-5 space-y-6 px-2">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-cyan-500/10 border border-cyan-400/25 text-cyan-300 text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Rust + Tauri v2 · VPS Dedicated</span>
          </div>

          <div className="space-y-3">
            <h1 className="text-3xl sm:text-4xl font-extrabold leading-tight tracking-tight text-white">
              {tr.welcomeTitle}
            </h1>
            <p className="text-slate-400 text-sm leading-relaxed">{tr.welcomeSub}</p>
          </div>

          <div className="grid grid-cols-1 gap-3">
            <div className="glass-panel rounded-2xl p-3.5 flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-400/25 flex items-center justify-center text-cyan-300 shrink-0">
                <Gamepad2 className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-white">
                  {lang === 'fa' ? 'همه بازی‌ها ۱۰۰٪ رایگان' : '100% Free Games Library'}
                </div>
                <div className="text-xs text-slate-400">
                  {lang === 'fa'
                    ? 'مدیر بازی و فایل EXE جدید می‌ذاره، شما با یک کلیک نصب و اجرا می‌کنی'
                    : 'Admin publishes free games and EXE packages directly from your VPS'}
                </div>
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-3.5 flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/25 flex items-center justify-center text-emerald-300 shrink-0">
                <Zap className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-white">
                  {lang === 'fa' ? 'دوستان آنلاین و وضعیت زنده بازی' : 'Live Friends & Now Playing'}
                </div>
                <div className="text-xs text-slate-400">
                  {lang === 'fa'
                    ? 'دقیقاً ببین دوستت همین لحظه داره چه بازی اجرا می‌کنه و دعوتش کن'
                    : 'Real-time presence over WebSocket shows what friends are playing right now'}
                </div>
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-3.5 flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-400/25 flex items-center justify-center text-indigo-300 shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-white">
                  {lang === 'fa' ? 'ثبت‌نام امن با کد ایمیل و شماره موبایل' : 'Email & Phone OTP Verification'}
                </div>
                <div className="text-xs text-slate-400">
                  {lang === 'fa'
                    ? 'تایید دومرحله‌ای با پیامک و ایمیل متصل به سرور VPS خودت'
                    : 'Verify accounts with 6-digit Email SMTP & SMS OTP codes'}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Auth Card */}
        <div className="lg:col-span-7">
          <div className="glass-panel rounded-3xl p-6 sm:p-7 shadow-2xl">
            {/* Mode tabs */}
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-black/35 border border-white/[0.06] mb-6">
              {(['login', 'register', 'reset'] as Mode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setMode(m);
                    clearFeedback();
                  }}
                  className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-semibold transition ${
                    mode === m
                      ? 'bg-gradient-to-r from-cyan-500/90 to-indigo-500/90 text-white shadow-glow'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {m === 'login' ? tr.loginTab : m === 'register' ? tr.registerTab : tr.forgotTab}
                </button>
              ))}
            </div>

            {/* Error / Success alerts */}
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

            {/* LOGIN FORM */}
            {mode === 'login' && (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    {tr.identifierLabel}
                  </label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-slate-500 absolute top-1/2 -translate-y-1/2 start-3.5" />
                    <input
                      type="text"
                      required
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="gamer_pro / user@mail.com / 0912..."
                      dir="ltr"
                      className="w-full bg-slate-950/70 border border-white/10 focus:border-cyan-400/60 rounded-xl py-2.5 ps-10 pe-4 text-sm text-white placeholder:text-slate-600 outline-none transition"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    {tr.passwordLabel}
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-500 absolute top-1/2 -translate-y-1/2 start-3.5" />
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      dir="ltr"
                      className="w-full bg-slate-950/70 border border-white/10 focus:border-cyan-400/60 rounded-xl py-2.5 ps-10 pe-4 text-sm text-white placeholder:text-slate-600 outline-none transition"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 rounded-xl font-bold text-sm bg-gradient-to-r from-cyan-500 to-indigo-500 hover:from-cyan-400 hover:to-indigo-400 text-white shadow-glow transition flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <span>{loading ? '...' : tr.loginBtn}</span>
                  <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                </button>

                {/* Quick Demo Login buttons when dev/preview server offers them */}
                {serverInfo?.demo_accounts && (
                  <div className="pt-4 mt-4 border-t border-white/[0.07] space-y-2.5">
                    <div className="text-[11px] text-slate-400 text-center">
                      {lang === 'fa'
                        ? 'برای تست سریع همین الان یکی از حساب‌های آماده را انتخاب کن:'
                        : 'Quick demo accounts to test right away:'}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => handleQuickDemo('player')}
                        className="py-2.5 px-3 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-cyan-500/25 text-cyan-200 text-xs font-semibold flex items-center justify-center gap-2 transition"
                      >
                        <Gamepad2 className="w-4 h-4 text-cyan-400" />
                        <span>{tr.quickDemoUser}</span>
                      </button>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => handleQuickDemo('admin')}
                        className="py-2.5 px-3 rounded-xl bg-indigo-950/70 hover:bg-indigo-900/70 border border-indigo-400/35 text-indigo-200 text-xs font-semibold flex items-center justify-center gap-2 transition"
                      >
                        <ShieldCheck className="w-4 h-4 text-indigo-400" />
                        <span>{tr.quickDemoAdmin}</span>
                      </button>
                    </div>
                  </div>
                )}
              </form>
            )}

            {/* REGISTER FORM (Username + Password + Email OTP + Phone OTP) */}
            {mode === 'register' && (
              <form onSubmit={handleRegister} className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      {tr.usernameLabel}
                    </label>
                    <div className="relative">
                      <UserIcon className="w-4 h-4 text-slate-500 absolute top-1/2 -translate-y-1/2 start-3" />
                      <input
                        type="text"
                        required
                        value={regUsername}
                        onChange={(e) => setRegUsername(e.target.value)}
                        placeholder="player2026"
                        dir="ltr"
                        className="w-full bg-slate-950/70 border border-white/10 focus:border-cyan-400/60 rounded-xl py-2 ps-9 pe-3 text-sm text-white outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      {tr.passwordLabel}
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-500 absolute top-1/2 -translate-y-1/2 start-3" />
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="حداقل ۶ کاراکتر"
                        className="w-full bg-slate-950/70 border border-white/10 focus:border-cyan-400/60 rounded-xl py-2 ps-9 pe-3 text-sm text-white outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Email + Email OTP */}
                <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/[0.07] space-y-2">
                  <label className="block text-xs font-semibold text-cyan-200">
                    {tr.emailLabel}
                  </label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Mail className="w-4 h-4 text-slate-500 absolute top-1/2 -translate-y-1/2 start-3" />
                      <input
                        type="email"
                        required
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        placeholder="you@example.com"
                        dir="ltr"
                        className="w-full bg-slate-950/70 border border-white/10 focus:border-cyan-400/60 rounded-xl py-2 ps-9 pe-3 text-sm text-white outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={sendingEmail}
                      onClick={handleSendEmailOtp}
                      className="px-3 py-2 rounded-xl text-xs font-semibold bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-400/30 shrink-0 transition"
                    >
                      {sendingEmail ? '...' : emailSent ? (lang === 'fa' ? 'ارسال مجدد' : 'Resend') : tr.sendEmailOtp}
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      required
                      maxLength={6}
                      value={emailCode}
                      onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, ''))}
                      placeholder={tr.emailCodeLabel}
                      dir="ltr"
                      className="flex-1 bg-slate-950/70 border border-white/10 focus:border-cyan-400/60 rounded-xl py-2 px-3 text-sm tracking-[0.25em] text-center font-bold text-cyan-300 outline-none"
                    />
                    {devOtpEmail && (
                      <span className="text-[11px] px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-400/30 shrink-0">
                        {tr.devOtpHint} <strong dir="ltr">{devOtpEmail}</strong>
                      </span>
                    )}
                  </div>
                </div>

                {/* Phone + SMS OTP */}
                <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/[0.07] space-y-2">
                  <label className="block text-xs font-semibold text-indigo-200">
                    {tr.phoneLabel}
                  </label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Phone className="w-4 h-4 text-slate-500 absolute top-1/2 -translate-y-1/2 start-3" />
                      <input
                        type="tel"
                        required
                        value={regPhone}
                        onChange={(e) => setRegPhone(e.target.value)}
                        placeholder="09123456789"
                        dir="ltr"
                        className="w-full bg-slate-950/70 border border-white/10 focus:border-indigo-400/60 rounded-xl py-2 ps-9 pe-3 text-sm text-white outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={sendingPhone}
                      onClick={handleSendPhoneOtp}
                      className="px-3 py-2 rounded-xl text-xs font-semibold bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-200 border border-indigo-400/30 shrink-0 transition"
                    >
                      {sendingPhone ? '...' : phoneSent ? (lang === 'fa' ? 'ارسال مجدد' : 'Resend') : tr.sendPhoneOtp}
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      required
                      maxLength={6}
                      value={phoneCode}
                      onChange={(e) => setPhoneCode(e.target.value.replace(/\D/g, ''))}
                      placeholder={tr.phoneCodeLabel}
                      dir="ltr"
                      className="flex-1 bg-slate-950/70 border border-white/10 focus:border-indigo-400/60 rounded-xl py-2 px-3 text-sm tracking-[0.25em] text-center font-bold text-indigo-300 outline-none"
                    />
                    {devOtpPhone && (
                      <span className="text-[11px] px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-400/30 shrink-0">
                        {tr.devOtpHint} <strong dir="ltr">{devOtpPhone}</strong>
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 rounded-xl font-bold text-sm bg-gradient-to-r from-cyan-500 to-indigo-500 hover:from-cyan-400 hover:to-indigo-400 text-white shadow-glow transition disabled:opacity-50"
                >
                  {loading ? '...' : tr.registerBtn}
                </button>
              </form>
            )}

            {/* RESET PASSWORD FORM */}
            {mode === 'reset' && (
              <form onSubmit={handleResetSubmit} className="space-y-4">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setResetChannel('email')}
                    className={`flex-1 py-2 rounded-xl text-xs font-semibold border transition ${
                      resetChannel === 'email'
                        ? 'bg-cyan-500/20 border-cyan-400/40 text-cyan-200'
                        : 'bg-slate-900/60 border-white/10 text-slate-400'
                    }`}
                  >
                    {tr.emailLabel}
                  </button>
                  <button
                    type="button"
                    onClick={() => setResetChannel('phone')}
                    className={`flex-1 py-2 rounded-xl text-xs font-semibold border transition ${
                      resetChannel === 'phone'
                        ? 'bg-indigo-500/20 border-indigo-400/40 text-indigo-200'
                        : 'bg-slate-900/60 border-white/10 text-slate-400'
                    }`}
                  >
                    {tr.phoneLabel}
                  </button>
                </div>

                <div className="flex gap-2">
                  <div className="relative flex-1">
                    {resetChannel === 'email' ? (
                      <Mail className="w-4 h-4 text-slate-500 absolute top-1/2 -translate-y-1/2 start-3.5" />
                    ) : (
                      <Phone className="w-4 h-4 text-slate-500 absolute top-1/2 -translate-y-1/2 start-3.5" />
                    )}
                    <input
                      type="text"
                      required
                      value={resetTarget}
                      onChange={(e) => setResetTarget(e.target.value)}
                      placeholder={resetChannel === 'email' ? 'you@example.com' : '09123456789'}
                      dir="ltr"
                      className="w-full bg-slate-950/70 border border-white/10 focus:border-cyan-400/60 rounded-xl py-2.5 ps-10 pe-3 text-sm text-white outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleSendResetOtp}
                    className="px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/15 text-white shrink-0"
                  >
                    {lang === 'fa' ? 'دریافت کد' : 'Send Code'}
                  </button>
                </div>

                {devOtpReset && (
                  <div className="text-xs px-3 py-2 rounded-xl bg-amber-500/15 text-amber-300 border border-amber-400/30">
                    {tr.devOtpHint} <strong dir="ltr">{devOtpReset}</strong>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-500 absolute top-1/2 -translate-y-1/2 start-3.5" />
                    <input
                      type="text"
                      required
                      maxLength={6}
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value)}
                      placeholder="کد ۶ رقمی"
                      dir="ltr"
                      className="w-full bg-slate-950/70 border border-white/10 focus:border-cyan-400/60 rounded-xl py-2.5 ps-10 pe-3 text-sm text-white outline-none"
                    />
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-500 absolute top-1/2 -translate-y-1/2 start-3.5" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={resetNewPass}
                      onChange={(e) => setResetNewPass(e.target.value)}
                      placeholder="رمز عبور جدید"
                      className="w-full bg-slate-950/70 border border-white/10 focus:border-cyan-400/60 rounded-xl py-2.5 ps-10 pe-3 text-sm text-white outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 rounded-xl font-bold text-sm bg-gradient-to-r from-cyan-500 to-indigo-500 text-white shadow-glow transition"
                >
                  {tr.resetBtn}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
