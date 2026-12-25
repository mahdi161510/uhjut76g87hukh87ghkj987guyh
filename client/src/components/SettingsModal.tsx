import React, { useState } from 'react';
import { X, Server, FolderOpen, Wifi, CheckCircle2, AlertCircle, Save } from 'lucide-react';
import { Language, LauncherConfig, ServerInfo } from '../types';
import { t } from '../i18n';
import { isTauriEnv } from '../lib/tauriBridge';

interface SettingsModalProps {
  lang: Language;
  config: LauncherConfig;
  serverInfo: ServerInfo | null;
  onClose: () => void;
  onSave: (nextConfig: LauncherConfig) => Promise<void>;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  lang,
  config,
  serverInfo,
  onClose,
  onSave,
}) => {
  const tr = t(lang);
  const [serverUrl, setServerUrl] = useState(config.server_url);
  const [installDir, setInstallDir] = useState(config.install_dir);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    const start = performance.now();
    try {
      const cleaned = serverUrl.trim().replace(/\/+$/, '');
      const res = await fetch(`${cleaned}/api/info`);
      const ms = Math.round(performance.now() - start);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setTestResult({
        ok: true,
        text:
          lang === 'fa'
            ? `اتصال موفق (${ms}ms) — نسخه ${data.version} · ${data.online_users} آنلاین`
            : `Connected (${ms}ms) — v${data.version} · ${data.online_users} online`,
      });
    } catch (err: any) {
      setTestResult({
        ok: false,
        text:
          lang === 'fa'
            ? `خطا در اتصال به VPS: ${err.message}`
            : `Failed to reach VPS: ${err.message}`,
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        ...config,
        server_url: serverUrl.trim().replace(/\/+$/, ''),
        install_dir: installDir.trim(),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="glass-panel rounded-3xl w-full max-w-lg p-6 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-extrabold text-white flex items-center gap-2">
            <Server className="w-5 h-5 text-cyan-400" />
            <span>{tr.settings}</span>
          </h3>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              {tr.serverUrlLabel}
            </label>
            <div className="flex gap-2">
              <input
                type="url"
                required
                value={serverUrl}
                onChange={(e) => setServerUrl(e.target.value)}
                placeholder="https://my-vps-domain.com or http://1.2.3.4:8080"
                dir="ltr"
                className="flex-1 bg-slate-950/80 border border-white/10 focus:border-cyan-400/60 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none"
              />
              <button
                type="button"
                disabled={testing}
                onClick={handleTest}
                className="px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-400/30 flex items-center gap-1.5 shrink-0 transition"
              >
                <Wifi className="w-3.5 h-3.5" />
                <span>{testing ? '...' : tr.testConnection}</span>
              </button>
            </div>
            {testResult && (
              <div
                className={`mt-2 px-3 py-2 rounded-xl text-xs flex items-center gap-2 ${
                  testResult.ok
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                }`}
              >
                {testResult.ok ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{testResult.text}</span>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              {tr.installDirLabel}
            </label>
            <div className="relative">
              <FolderOpen className="w-4 h-4 text-slate-500 absolute top-1/2 -translate-y-1/2 start-3.5" />
              <input
                type="text"
                required
                value={installDir}
                onChange={(e) => setInstallDir(e.target.value)}
                dir="ltr"
                className="w-full bg-slate-950/80 border border-white/10 focus:border-cyan-400/60 rounded-xl py-2.5 ps-10 pe-3 text-xs text-white outline-none"
              />
            </div>
          </div>

          {/* Server OTP status */}
          {serverInfo && (
            <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/[0.07] text-xs space-y-1.5 text-slate-300">
              <div className="font-bold text-slate-200">
                {lang === 'fa' ? 'وضعیت سرویس‌های سرور VPS:' : 'VPS OTP Services:'}
              </div>
              <div className="flex justify-between">
                <span>{lang === 'fa' ? 'ارسال ایمیل (SMTP)' : 'Email OTP (SMTP)'}</span>
                <span className={serverInfo.smtp_enabled ? 'text-emerald-300 font-semibold' : 'text-amber-300'}>
                  {serverInfo.smtp_enabled
                    ? lang === 'fa'
                      ? 'فعال'
                      : 'Active'
                    : lang === 'fa'
                    ? 'حالت تست (Dev Mode)'
                    : 'Dev Test Mode'}
                </span>
              </div>
              <div className="flex justify-between">
                <span>{lang === 'fa' ? 'ارسال پیامک (SMS OTP)' : 'Phone SMS OTP'}</span>
                <span className="text-cyan-300 font-semibold" dir="ltr">
                  {serverInfo.sms_provider}
                </span>
              </div>
              {!isTauriEnv() && (
                <div className="text-[11px] text-slate-400 pt-1 border-t border-white/[0.06]">
                  {lang === 'fa'
                    ? 'نکته: در نسخه دسکتاپ ویندوز (.exe) آدرس VPS شما به صورت دائمی ذخیره می‌شود.'
                    : 'In the Windows Tauri .exe app, your VPS URL is saved permanently on disk.'}
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-white/[0.06] hover:bg-white/[0.1] text-slate-300"
            >
              {tr.close}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-cyan-500 to-indigo-500 text-white shadow-glow flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{tr.saveSettings}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
