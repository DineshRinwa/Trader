import React, { useState } from 'react';
import { Lock, Eye, EyeOff, ArrowRight, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { Button } from '@/components/ui/Button';

export function LoginGate() {
  const { login } = useAuth();
  const toast = useToast();
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!password.trim()) {
      toast.warning('Please enter your access password.');
      return;
    }

    setSubmitting(true);
    try {
      const data = await login(password);
      if (data.role === 'admin') {
        toast.success('Welcome back, Dinesh');
      } else {
        toast.info({
          title: 'Read-Only Access',
          message: `Signed in as ${data.label || 'Viewer'}. Editing is disabled.`,
        });
      }
      setPassword('');
    } catch (err) {
      toast.error({
        title: 'Access Denied',
        message: err.message || 'Invalid password. Please check and try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-background text-foreground font-sans flex items-center justify-center p-4 transition-colors duration-150">
      <div className="w-full max-w-md rounded-xl bg-card border border-border shadow-modal p-6 sm:p-8 space-y-6 animate-scale-in">
        <div className="flex flex-col items-center text-center space-y-3">
          <span className="w-12 h-12 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow-card">
            <Lock className="w-5 h-5" aria-hidden="true" />
          </span>
          <div className="space-y-1">
            <h1 className="text-xl font-bold tracking-tight text-foreground">
              Nag Funds Trading Journal
            </h1>
            <p className="text-xs text-muted-foreground">
              Enter your owner password for full access, or a viewer passcode for read-only proof of work.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="gate-password"
              className="block text-xs font-semibold text-foreground"
            >
              Access Password
            </label>
            <div className="relative flex items-center">
              <input
                id="gate-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password or viewer passcode..."
                autoFocus
                autoComplete="current-password"
                className="w-full h-11 pl-3.5 pr-11 rounded-lg border border-input bg-surface-low text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2.5 w-8 h-8 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <Button
            type="submit"
            variant="primary"
            size="md"
            isLoading={submitting}
            className="w-full justify-center"
            icon={ArrowRight}
          >
            {submitting ? 'Verifying...' : 'Unlock Workspace'}
          </Button>
        </form>

        <div className="pt-4 border-t border-border flex items-center justify-center gap-2 text-[11px] text-muted-foreground">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Protected by HttpOnly session cookies</span>
        </div>
      </div>
    </div>
  );
}
