import React, { useState, useEffect, useCallback } from 'react';
import { KeyRound, Plus, Copy, Check, Trash2, Power, Pencil, Shuffle } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { authService } from '@/services/authService';
import { useToast } from '@/context/ToastContext';
import { formatDate } from '@/utils/formatters';

function generateRandomPasscode(length = 10) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function AccessPassCard() {
  const toast = useToast();
  const [passes, setPasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [label, setLabel] = useState('');
  const [passcode, setPasscode] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [lastCreatedPlain, setLastCreatedPlain] = useState(null);
  const [copied, setCopied] = useState(false);

  const [editingPass, setEditingPass] = useState(null);
  const [editLabel, setEditLabel] = useState('');
  const [editPasscode, setEditPasscode] = useState('');
  const [editExpiresAt, setEditExpiresAt] = useState('');

  const loadPasses = useCallback(async () => {
    try {
      const list = await authService.listAccessPasses();
      setPasses(Array.isArray(list) ? list : []);
    } catch (err) {
      toast.error(err.message || 'Failed to load viewer passcodes.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadPasses();
  }, [loadPasses]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!label.trim() || passcode.trim().length < 4) {
      toast.warning('Enter a label and a passcode (min 4 characters).');
      return;
    }
    setSaving(true);
    try {
      const created = await authService.createAccessPass({
        label: label.trim(),
        passcode,
        expiresAt: expiresAt || null,
      });
      setPasses((prev) => [created, ...prev]);
      setLastCreatedPlain({ label: created.label, passcode });
      setLabel('');
      setPasscode('');
      setExpiresAt('');
      toast.success(`Viewer passcode "${created.label}" created.`);
    } catch (err) {
      toast.error(err.message || 'Failed to create passcode.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (pass) => {
    try {
      const updated = await authService.updateAccessPass(pass.id, {
        isActive: !pass.isActive,
      });
      setPasses((prev) => prev.map((p) => (p.id === pass.id ? updated : p)));
      toast.info(updated.isActive ? `Enabled "${updated.label}"` : `Disabled "${updated.label}"`);
    } catch (err) {
      toast.error(err.message || 'Failed to update passcode status.');
    }
  };

  const handleDelete = async (pass) => {
    try {
      await authService.deleteAccessPass(pass.id);
      setPasses((prev) => prev.filter((p) => p.id !== pass.id));
      toast.success(`Revoked "${pass.label}"`);
    } catch (err) {
      toast.error(err.message || 'Failed to delete passcode.');
    }
  };

  const openEditModal = (pass) => {
    setEditingPass(pass);
    setEditLabel(pass.label);
    setEditPasscode('');
    setEditExpiresAt(pass.expiresAt ? new Date(pass.expiresAt).toISOString().slice(0, 10) : '');
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingPass || !editLabel.trim()) return;
    setSaving(true);
    try {
      const updated = await authService.updateAccessPass(editingPass.id, {
        label: editLabel.trim(),
        ...(editPasscode ? { passcode: editPasscode } : {}),
        expiresAt: editExpiresAt || null,
      });
      setPasses((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      if (editPasscode) {
        setLastCreatedPlain({ label: updated.label, passcode: editPasscode });
      }
      setEditingPass(null);
      toast.success('Viewer passcode updated.');
    } catch (err) {
      toast.error(err.message || 'Failed to update passcode.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyPlain = async () => {
    if (!lastCreatedPlain) return;
    try {
      await navigator.clipboard.writeText(lastCreatedPlain.passcode);
      setCopied(true);
      toast.success('Passcode copied to clipboard.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Unable to copy automatically.');
    }
  };

  return (
    <Card className="p-6 space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-full bg-muted flex items-center justify-center text-foreground shrink-0">
            <KeyRound className="w-5 h-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-foreground tracking-tight">
              Viewer Access Passcodes (Proof of Work)
            </h2>
            <p className="text-xs text-muted-foreground">
              Share a read-only passcode so others can view your trading performance without editing anything or seeing your Profile.
            </p>
          </div>
        </div>
        <Badge variant="neutral">{passes.filter((p) => p.isActive).length} Active</Badge>
      </div>

      {/* Create Passcode Form */}
      <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
        <div className="md:col-span-4 space-y-1">
          <label className="block text-[11px] font-semibold text-muted-foreground">
            Viewer Label
          </label>
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="e.g. Recruiter / Mentor"
            className="w-full h-10 px-3 rounded-lg border border-input bg-surface-low text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>

        <div className="md:col-span-4 space-y-1">
          <label className="block text-[11px] font-semibold text-muted-foreground">
            Passcode (min 4 chars)
          </label>
          <div className="relative flex items-center">
            <input
              type="text"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="Enter or generate..."
              className="w-full h-10 pl-3 pr-9 rounded-lg border border-input bg-surface-low font-mono text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <button
              type="button"
              onClick={() => setPasscode(generateRandomPasscode())}
              className="absolute right-2 w-7 h-7 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
              title="Generate random passcode"
              aria-label="Generate random passcode"
            >
              <Shuffle className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="md:col-span-2 space-y-1">
          <label className="block text-[11px] font-semibold text-muted-foreground">
            Expires (Optional)
          </label>
          <input
            type="date"
            value={expiresAt}
            onChange={(e) => setExpiresAt(e.target.value)}
            className="w-full h-10 px-2.5 rounded-lg border border-input bg-surface-low text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>

        <div className="md:col-span-2">
          <Button type="submit" variant="primary" size="md" icon={Plus} isLoading={saving} className="w-full justify-center">
            Create
          </Button>
        </div>
      </form>

      {/* One-time Copy Box */}
      {lastCreatedPlain && (
        <div className="rounded-lg border border-profit/40 bg-profit-surface/60 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="space-y-0.5">
            <p className="font-semibold text-on-profit-surface">
              Passcode ready for &ldquo;{lastCreatedPlain.label}&rdquo; (shown once — copy now)
            </p>
            <p className="font-mono text-sm font-bold text-on-profit-surface select-all">
              {lastCreatedPlain.passcode}
            </p>
          </div>
          <Button variant="outline" size="sm" icon={copied ? Check : Copy} onClick={handleCopyPlain}>
            {copied ? 'Copied' : 'Copy'}
          </Button>
        </div>
      )}

      {/* Existing Passcodes List */}
      <div className="space-y-2">
        {loading ? (
          <p className="text-xs text-muted-foreground py-2">Loading passcodes...</p>
        ) : passes.length === 0 ? (
          <p className="text-xs text-muted-foreground py-3 rounded-lg border border-dashed border-border text-center bg-surface-low">
            No viewer passcodes created yet. Only your owner password can access the app.
          </p>
        ) : (
          passes.map((pass) => {
            const isExpired = pass.expiresAt && new Date(pass.expiresAt).getTime() <= Date.now();
            return (
              <div
                key={pass.id}
                className="rounded-lg border border-border bg-surface-low px-4 py-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-foreground">{pass.label}</span>
                    <Badge variant={pass.isActive && !isExpired ? 'profit' : 'loss'}>
                      {isExpired ? 'Expired' : pass.isActive ? 'Active' : 'Disabled'}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-muted-foreground font-mono">
                    Created {formatDate(pass.createdAt, 'MMM dd, yyyy')}
                    {pass.expiresAt ? ` · Expires ${formatDate(pass.expiresAt, 'MMM dd, yyyy')}` : ' · No expiry'}
                    {pass.lastUsedAt ? ` · Last used ${formatDate(pass.lastUsedAt, 'MMM dd, HH:mm')}` : ' · Never used'}
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    icon={Power}
                    onClick={() => handleToggleActive(pass)}
                    title={pass.isActive ? 'Disable passcode' : 'Enable passcode'}
                  >
                    {pass.isActive ? 'Disable' : 'Enable'}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    icon={Pencil}
                    onClick={() => openEditModal(pass)}
                    title="Edit label or change passcode"
                  >
                    Edit
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    icon={Trash2}
                    onClick={() => handleDelete(pass)}
                    title="Delete & revoke immediately"
                  >
                    Revoke
                  </Button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Edit Passcode Modal */}
      {editingPass && (
        <Modal
          isOpen={Boolean(editingPass)}
          onClose={() => setEditingPass(null)}
          title={`Edit Viewer Passcode — ${editingPass.label}`}
          maxWidth="max-w-md"
        >
          <form onSubmit={handleSaveEdit} className="space-y-4 font-sans">
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-foreground">Viewer Label</label>
              <input
                type="text"
                value={editLabel}
                onChange={(e) => setEditLabel(e.target.value)}
                required
                className="w-full h-10 px-3 rounded-lg border border-input bg-surface-low text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-foreground">
                New Passcode (leave blank to keep existing)
              </label>
              <input
                type="text"
                value={editPasscode}
                onChange={(e) => setEditPasscode(e.target.value)}
                placeholder="Optional new passcode (min 4 chars)..."
                className="w-full h-10 px-3 rounded-lg border border-input bg-surface-low font-mono text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-foreground">Expires (Optional)</label>
              <input
                type="date"
                value={editExpiresAt}
                onChange={(e) => setEditExpiresAt(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-input bg-surface-low text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
              <Button type="button" variant="secondary" size="sm" onClick={() => setEditingPass(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" isLoading={saving}>
                Save Changes
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </Card>
  );
}
