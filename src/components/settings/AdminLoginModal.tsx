import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { signInAsAdmin } from '../../services/siteApi';

interface AdminLoginModalProps {
  open: boolean;
  onSuccess: () => void;
  onClose: () => void;
}

export function AdminLoginModal({
  open,
  onSuccess,
  onClose,
}: AdminLoginModalProps) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await signInAsAdmin(password);
      setPassword('');
      onSuccess();
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : 'Sign-in failed. Try again.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Administrator sign in"
      onClick={onClose}
    >
      <div
        className="settings-modal admin-login-modal"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="settings-header">
          <div>
            <h2>Administrator sign in</h2>
            <p>Sign in to edit RayTV&apos;s shared programme.</p>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close sign in"
          >
            <X size={20} />
          </button>
        </div>
        <form className="settings-body" onSubmit={(event) => void handleSubmit(event)}>
          <label className="setting-copy" htmlFor="raytv-admin-password">
            Administrator password
          </label>
          <input
            id="raytv-admin-password"
            className="tmdb-key-input"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
          {error && <p className="admin-login-error" role="alert">{error}</p>}
          <button className="tmdb-test-btn" type="submit" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  );
}
