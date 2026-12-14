import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useCadence } from '../context/CadenceContext';

interface CloudSyncModalProps {
  open: boolean;
  onClose: () => void;
}

export function CloudSyncModal({ open, onClose }: CloudSyncModalProps) {
  const { isConfigured, loading, user, signInWithEmail, signUpWithEmail, signOut } =
    useAuth();
  const { cloudSyncStatus, lastCloudSyncAt, cloudSyncError } = useCadence();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: 'error' | 'info'; text: string } | null>(
    null
  );

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setSubmitting(true);
    try {
      if (mode === 'signin') {
        const { error } = await signInWithEmail(email, password);
        if (error) {
          setMessage({ type: 'error', text: error });
        } else {
          onClose();
        }
      } else {
        const { error, needsConfirmation } = await signUpWithEmail(email, password);
        if (error) {
          setMessage({ type: 'error', text: error });
        } else if (needsConfirmation) {
          setMessage({
            type: 'info',
            text: 'Account created! Check your email to confirm, then sign in.',
          });
        } else {
          onClose();
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#111827]">
              Supabase Cloud Sync
            </h2>
            <p className="mt-0.5 text-xs text-[#6B7280]">
              Syncs tasks, notes, images, voice memos, Vault files, AI API key &amp; Google Drive config across all PCs automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-xs text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
          >
            ✕
          </button>
        </div>

        {!isConfigured ? (
          <div className="mt-4 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-4 text-xs text-[#92400E]">
            <p className="font-semibold">Supabase keys not configured yet</p>
            <p className="mt-1 leading-relaxed">
              Add <code className="rounded bg-white/70 px-1">VITE_SUPABASE_URL</code> and{' '}
              <code className="rounded bg-white/70 px-1">VITE_SUPABASE_ANON_KEY</code> to
              your <code className="rounded bg-white/70 px-1">.env</code> file (locally)
              or Cloudflare Pages environment variables, then restart/redeploy.
            </p>
          </div>
        ) : loading ? (
          <div className="mt-6 text-center text-xs text-[#6B7280]">
            Checking session...
          </div>
        ) : user ? (
          <div className="mt-4 space-y-4">
            <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[#6B7280]">Signed in as</span>
                <span className="font-medium text-[#111827]">{user.email}</span>
              </div>
              <div className="mt-2 flex items-center justify-between">
                <span className="text-[#6B7280]">Sync status</span>
                <span
                  className={`font-medium ${
                    cloudSyncStatus === 'synced'
                      ? 'text-[#059669]'
                      : cloudSyncStatus === 'error'
                        ? 'text-[#DC2626]'
                        : 'text-[#D97706]'
                  }`}
                >
                  {cloudSyncStatus === 'synced'
                    ? 'Synced'
                    : cloudSyncStatus === 'syncing'
                      ? 'Syncing...'
                      : cloudSyncStatus === 'error'
                        ? 'Error'
                        : 'Local only'}
                </span>
              </div>
              {lastCloudSyncAt && (
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-[#6B7280]">Last synced</span>
                  <span className="text-[#374151]">
                    {new Date(lastCloudSyncAt).toLocaleTimeString()}
                  </span>
                </div>
              )}
              {cloudSyncError && (
                <p className="mt-2 text-[11px] text-[#DC2626]">{cloudSyncError}</p>
              )}
            </div>

            <button
              type="button"
              onClick={async () => {
                await signOut();
                onClose();
              }}
              className="w-full rounded-lg border border-[#E5E7EB] bg-white px-4 py-2 text-xs font-medium text-[#374151] hover:bg-[#F9FAFB]"
            >
              Sign out (continue in local mode)
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-3">
            <div className="flex rounded-lg bg-[#F3F4F6] p-1 text-xs font-medium">
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setMessage(null);
                }}
                className={`flex-1 rounded-md py-1.5 transition-colors ${
                  mode === 'signin'
                    ? 'bg-white text-[#111827] shadow-2xs'
                    : 'text-[#6B7280]'
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setMessage(null);
                }}
                className={`flex-1 rounded-md py-1.5 transition-colors ${
                  mode === 'signup'
                    ? 'bg-white text-[#111827] shadow-2xs'
                    : 'text-[#6B7280]'
                }`}
              >
                Create account
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#374151]">
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1 w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-xs text-[#111827] outline-none focus:border-[#4F46E5]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#374151]">
                Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="mt-1 w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-xs text-[#111827] outline-none focus:border-[#4F46E5]"
              />
            </div>

            {message && (
              <p
                className={`rounded-lg px-3 py-2 text-xs ${
                  message.type === 'error'
                    ? 'bg-[#FEF2F2] text-[#DC2626]'
                    : 'bg-[#EEF2FF] text-[#4338CA]'
                }`}
              >
                {message.text}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-[#111827] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1F2937] disabled:opacity-50"
            >
              {submitting
                ? 'Please wait...'
                : mode === 'signin'
                  ? 'Sign in & Sync'
                  : 'Create account & Sync'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
