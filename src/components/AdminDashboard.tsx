import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Loader2,
  MapPin,
  Plus,
  ShieldAlert,
  Users,
  XCircle,
} from 'lucide-react';
import {
  adminFetchAuditLogs,
  adminFetchUsers,
  adminReviewVerification,
  adminSeedCampusDataset,
  adminUpdateUserRole,
  adminUpsertCategory,
  adminUpsertLocation,
  makeSafeId,
} from '../services/firestoreService.ts';
import type {
  AgentActivity,
  AiMatch,
  AuditLog,
  CampusLocation,
  FoundItem,
  ItemCategory,
  LostItem,
  RecoveryRequest,
  UserProfile,
  UserRole,
  VerificationSubmission,
} from '../types/detective.ts';

interface AdminDashboardProps {
  lostItems: LostItem[];
  foundItems: FoundItem[];
  matches: AiMatch[];
  verifications: VerificationSubmission[];
  recoveries: RecoveryRequest[];
  activities: AgentActivity[];
  locations: CampusLocation[];
  categories: ItemCategory[];
  onRefresh: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  lostItems,
  foundItems,
  matches,
  verifications,
  recoveries,
  activities,
  locations,
  categories,
  onRefresh,
}) => {
  const [tab, setTab] = useState<'verifications' | 'reports' | 'users' | 'config' | 'audit'>(
    'verifications',
  );
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loadingAdminData, setLoadingAdminData] = useState(false);
  const [actionMsg, setActionMsg] = useState('');

  // Approval inputs
  const [pickupLocation, setPickupLocation] = useState('Campus Security Dispatch Desk (Room 104)');
  const [pickupInstructions, setPickupInstructions] = useState(
    'Bring your valid Student/Faculty ID card between 8:00 AM and 6:00 PM to collect the item.',
  );
  const [adminNotes, setAdminNotes] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Add Location / Category inputs
  const [newLocName, setNewLocName] = useState('');
  const [newLocZone, setNewLocZone] = useState('Academic Core');
  const [newLocCode, setNewLocCode] = useState('');
  const [newCatName, setNewCatName] = useState('');

  const loadAdminExtras = async () => {
    setLoadingAdminData(true);
    try {
      const [u, logs] = await Promise.all([adminFetchUsers(), adminFetchAuditLogs()]);
      setUsers(u);
      setAuditLogs(logs);
    } finally {
      setLoadingAdminData(false);
    }
  };

  useEffect(() => {
    void loadAdminExtras();
  }, []);

  // Suspicious / duplicate report detector
  const suspiciousPairs = useMemo(() => {
    const seen = new Map<string, string>();
    const flags: Array<{ id: string; itemName: string; reason: string }> = [];
    for (const item of lostItems) {
      const key = `${item.category}|${item.itemName.toLowerCase().trim()}|${item.lastSeenLocation}`;
      if (seen.has(key)) {
        flags.push({
          id: item.id,
          itemName: item.itemName,
          reason: `Potential duplicate of report ${seen.get(key)} in ${item.lastSeenLocation}`,
        });
      } else {
        seen.set(key, item.id);
      }
    }
    return flags;
  }, [lostItems]);

  const handleDecision = async (
    sub: VerificationSubmission,
    decision: 'Approved' | 'Rejected',
  ) => {
    const match = matches.find((m) => m.id === sub.matchId);
    if (!match) {
      setActionMsg('Associated match record not found.');
      return;
    }
    setBusyId(sub.id);
    try {
      await adminReviewVerification(
        sub,
        match,
        decision,
        adminNotes || `Admin ${decision.toLowerCase()} verification claim.`,
        pickupLocation,
        pickupInstructions,
      );
      setActionMsg(`Verification ${sub.id} marked ${decision}.`);
      setAdminNotes('');
      onRefresh();
      await loadAdminExtras();
    } finally {
      setBusyId(null);
    }
  };

  const handleRoleChange = async (uid: string, role: UserRole) => {
    setBusyId(uid);
    try {
      await adminUpdateUserRole(uid, role);
      setActionMsg(`Updated user role to ${role}.`);
      await loadAdminExtras();
    } finally {
      setBusyId(null);
    }
  };

  const handleAddLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLocName.trim() || !newLocCode.trim()) return;
    await adminUpsertLocation({
      id: makeSafeId('loc'),
      name: newLocName.trim(),
      zone: newLocZone.trim(),
      buildingCode: newLocCode.trim().toUpperCase(),
      latitude: 37.427,
      longitude: -122.17,
      active: true,
    });
    setNewLocName('');
    setNewLocCode('');
    setActionMsg('Campus location added.');
    onRefresh();
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    await adminUpsertCategory({
      id: makeSafeId('cat'),
      name: newCatName.trim(),
      description: `Reports for ${newCatName.trim()}`,
      active: true,
    });
    setNewCatName('');
    setActionMsg('Category added.');
    onRefresh();
  };

  const handleSeedDataset = async () => {
    setBusyId('seed');
    try {
      await adminSeedCampusDataset();
      setActionMsg('Loaded campus locations, categories, and sample reports into Firestore.');
      onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">Administration Console</h1>
          <p className="text-sm text-slate-400 mt-1">
            Review verification claims, resolve ownership disputes, monitor AI agents, and manage
            campus zones.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSeedDataset}
          disabled={busyId === 'seed'}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-white whitespace-nowrap shrink-0"
        >
          {busyId === 'seed' ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Database className="w-4 h-4 text-cyan-300" />
          )}
          Load Sample Campus Dataset
        </button>
      </div>

      {actionMsg && (
        <div className="rounded-xl border border-cyan-500/40 bg-cyan-950/25 px-4 py-3 text-sm text-cyan-200">
          {actionMsg}
        </div>
      )}

      {/* Platform Statistics */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="rounded-xl border border-slate-800 bg-[#0B1120] p-4">
          <p className="text-xs text-slate-400">Lost Reports</p>
          <p className="text-2xl font-bold text-white mt-1 font-mono tabular-nums">
            {lostItems.length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0B1120] p-4">
          <p className="text-xs text-slate-400">Found Reports</p>
          <p className="text-2xl font-bold text-cyan-300 mt-1 font-mono tabular-nums">
            {foundItems.length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0B1120] p-4">
          <p className="text-xs text-slate-400">Pending Claims</p>
          <p className="text-2xl font-bold text-amber-300 mt-1 font-mono tabular-nums">
            {verifications.filter((v) => v.status !== 'Approved' && v.status !== 'Rejected').length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0B1120] p-4">
          <p className="text-xs text-slate-400">Recoveries</p>
          <p className="text-2xl font-bold text-emerald-400 mt-1 font-mono tabular-nums">
            {recoveries.filter((r) => r.status === 'Recovered').length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0B1120] p-4">
          <p className="text-xs text-slate-400">Duplicate Alerts</p>
          <p className="text-2xl font-bold text-rose-400 mt-1 font-mono tabular-nums">
            {suspiciousPairs.length}
          </p>
        </div>
      </div>

      {/* Tab Bar */}
      <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-[#0B1120] border border-slate-800 w-fit">
        {[
          { id: 'verifications', label: 'Verifications & Disputes' },
          { id: 'reports', label: 'All Reports & Duplicates' },
          { id: 'users', label: 'Users & Roles' },
          { id: 'config', label: 'Locations & Categories' },
          { id: 'audit', label: 'Audit & Agent Logs' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              tab === t.id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Verifications Tab */}
      {tab === 'verifications' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-800 bg-[#0B1120] p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Default Approval Pickup Location
              </label>
              <input
                type="text"
                value={pickupLocation}
                onChange={(e) => setPickupLocation(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-[#060913] border border-slate-800 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Collection Instructions (Shared Privately on Approval)
              </label>
              <input
                type="text"
                value={pickupInstructions}
                onChange={(e) => setPickupInstructions(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-[#060913] border border-slate-800 text-sm text-white"
              />
            </div>
          </div>

          {verifications.length === 0 ? (
            <div className="rounded-2xl border border-slate-800 bg-[#0B1120] p-10 text-center text-sm text-slate-400">
              No ownership verification claims pending review.
            </div>
          ) : (
            <div className="space-y-4">
              {verifications.map((sub) => (
                <div
                  key={sub.id}
                  className="rounded-2xl border border-slate-800 bg-[#0B1120] p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm font-semibold text-white">
                      Claim {sub.id} · Match {sub.matchId}
                    </div>
                    <div className="text-xs font-mono tabular-nums text-cyan-300">
                      AI Evaluation: {sub.aiEvaluationScore}% ({sub.aiEvaluationMode}) · {sub.status}
                    </div>
                  </div>
                  <p className="text-xs text-slate-300">{sub.aiEvaluationNotes}</p>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {sub.questions.map((q, idx) => (
                      <div
                        key={q}
                        className="rounded-xl border border-slate-800 bg-[#060913] p-3 text-xs space-y-1"
                      >
                        <p className="text-slate-400 font-medium">{q}</p>
                        <p className="text-white">{sub.answers[idx] || '—'}</p>
                      </div>
                    ))}
                  </div>

                  {sub.status !== 'Approved' && sub.status !== 'Rejected' && (
                    <div className="flex flex-col sm:flex-row gap-3 pt-2">
                      <input
                        type="text"
                        value={adminNotes}
                        onChange={(e) => setAdminNotes(e.target.value)}
                        placeholder="Optional reviewer note..."
                        className="flex-1 px-3.5 py-2 rounded-xl bg-[#060913] border border-slate-800 text-xs text-white"
                      />
                      <button
                        type="button"
                        disabled={busyId === sub.id}
                        onClick={() => handleDecision(sub, 'Approved')}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Approve Recovery
                      </button>
                      <button
                        type="button"
                        disabled={busyId === sub.id}
                        onClick={() => handleDecision(sub, 'Rejected')}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-rose-500/40 text-rose-300 hover:bg-rose-950/30 text-xs font-semibold"
                      >
                        <XCircle className="w-4 h-4" />
                        Reject Claim
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Reports & Duplicate Check Tab */}
      {tab === 'reports' && (
        <div className="space-y-6">
          {suspiciousPairs.length > 0 && (
            <div className="rounded-2xl border border-rose-500/30 bg-rose-950/15 p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-rose-300">
                <ShieldAlert className="w-4 h-4" />
                Potential Duplicate Reports Detected
              </div>
              {suspiciousPairs.map((flag) => (
                <p key={flag.id} className="text-xs text-rose-200">
                  {flag.itemName} ({flag.id}): {flag.reason}
                </p>
              ))}
            </div>
          )}

          <div className="rounded-2xl border border-slate-800 bg-[#0B1120] p-6 overflow-x-auto">
            <h2 className="text-base font-semibold text-white mb-4">All Campus Reports</h2>
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-xs text-slate-400">
                  <th className="py-2 pr-4">Type</th>
                  <th className="py-2 pr-4">Item Name</th>
                  <th className="py-2 pr-4">Category</th>
                  <th className="py-2 pr-4">Location</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {lostItems.map((l) => (
                  <tr key={l.id}>
                    <td className="py-2.5 pr-4 text-xs text-amber-300">Lost</td>
                    <td className="py-2.5 pr-4 text-white font-medium">{l.itemName}</td>
                    <td className="py-2.5 pr-4 text-slate-300">{l.category}</td>
                    <td className="py-2.5 pr-4 text-slate-400">{l.lastSeenLocation}</td>
                    <td className="py-2.5 text-xs text-cyan-300">{l.status}</td>
                  </tr>
                ))}
                {foundItems.map((f) => (
                  <tr key={f.id}>
                    <td className="py-2.5 pr-4 text-xs text-cyan-300">Found</td>
                    <td className="py-2.5 pr-4 text-white font-medium">{f.itemName}</td>
                    <td className="py-2.5 pr-4 text-slate-300">{f.category}</td>
                    <td className="py-2.5 pr-4 text-slate-400">{f.foundLocation}</td>
                    <td className="py-2.5 text-xs text-emerald-300">{f.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Users Tab */}
      {tab === 'users' && (
        <div className="rounded-2xl border border-slate-800 bg-[#0B1120] p-6 overflow-x-auto">
          <div className="flex items-center gap-2 mb-4">
            <Users className="w-4 h-4 text-blue-400" />
            <h2 className="text-base font-semibold text-white">Campus Users &amp; RBAC</h2>
          </div>
          {loadingAdminData ? (
            <p className="text-sm text-slate-400">Loading users...</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-xs text-slate-400">
                  <th className="py-2 pr-4">Name</th>
                  <th className="py-2 pr-4">Email</th>
                  <th className="py-2 pr-4">Verified</th>
                  <th className="py-2">Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {users.map((u) => (
                  <tr key={u.uid}>
                    <td className="py-2.5 pr-4 text-white font-medium">{u.displayName}</td>
                    <td className="py-2.5 pr-4 text-slate-300">{u.email}</td>
                    <td className="py-2.5 pr-4 text-xs">
                      {u.emailVerified ? 'Verified' : 'Unverified'}
                    </td>
                    <td className="py-2.5">
                      <select
                        value={u.role}
                        disabled={busyId === u.uid}
                        onChange={(e) => handleRoleChange(u.uid, e.target.value as UserRole)}
                        className="px-2.5 py-1 rounded-lg bg-[#060913] border border-slate-800 text-xs text-white"
                      >
                        <option value="student">student</option>
                        <option value="faculty">faculty</option>
                        <option value="staff">staff</option>
                        <option value="admin">admin</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Locations & Categories Tab */}
      {tab === 'config' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-slate-800 bg-[#0B1120] p-6 space-y-4">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-cyan-300" />
              <h2 className="text-base font-semibold text-white">Campus Locations</h2>
            </div>
            <form onSubmit={handleAddLocation} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={newLocName}
                onChange={(e) => setNewLocName(e.target.value)}
                placeholder="Building name"
                className="px-3 py-2 rounded-xl bg-[#060913] border border-slate-800 text-xs text-white"
              />
              <input
                type="text"
                value={newLocZone}
                onChange={(e) => setNewLocZone(e.target.value)}
                placeholder="Zone"
                className="px-3 py-2 rounded-xl bg-[#060913] border border-slate-800 text-xs text-white"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newLocCode}
                  onChange={(e) => setNewLocCode(e.target.value)}
                  placeholder="Code"
                  className="w-20 px-3 py-2 rounded-xl bg-[#060913] border border-slate-800 text-xs text-white"
                />
                <button
                  type="submit"
                  className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-blue-600 text-xs font-semibold text-white"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>
            </form>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {locations.map((loc) => (
                <div
                  key={loc.id}
                  className="flex items-center justify-between text-xs border-b border-slate-800/70 pb-2"
                >
                  <span className="text-white font-medium">{loc.name}</span>
                  <span className="text-slate-400 font-mono">
                    {loc.buildingCode} · {loc.zone}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#0B1120] p-6 space-y-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-violet-400" />
              <h2 className="text-base font-semibold text-white">Managed Categories</h2>
            </div>
            <form onSubmit={handleAddCategory} className="flex gap-2">
              <input
                type="text"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="New item category"
                className="flex-1 px-3 py-2 rounded-xl bg-[#060913] border border-slate-800 text-xs text-white"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-blue-600 text-xs font-semibold text-white"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Category
              </button>
            </form>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {categories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center justify-between text-xs border-b border-slate-800/70 pb-2"
                >
                  <span className="text-white font-medium">{cat.name}</span>
                  <span className="text-slate-400">{cat.active ? 'Active' : 'Disabled'}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Audit & Agent Logs Tab */}
      {tab === 'audit' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-slate-800 bg-[#0B1120] p-6 space-y-3">
            <h2 className="text-base font-semibold text-white">Admin Audit Logs</h2>
            {auditLogs.length === 0 ? (
              <p className="text-xs text-slate-400">No audit entries recorded yet.</p>
            ) : (
              auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="text-xs border-b border-slate-800/70 pb-2.5 space-y-0.5"
                >
                  <p className="font-semibold text-white">{log.action}</p>
                  <p className="text-slate-400">{log.details}</p>
                </div>
              ))
            )}
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#0B1120] p-6 space-y-3">
            <h2 className="text-base font-semibold text-white">AI Agent Activity Stream</h2>
            {activities.length === 0 ? (
              <p className="text-xs text-slate-400">No agent activity logged yet.</p>
            ) : (
              activities.slice(0, 12).map((act) => (
                <div
                  key={act.id}
                  className="text-xs border-b border-slate-800/70 pb-2.5 space-y-0.5"
                >
                  <div className="flex justify-between">
                    <span className="font-semibold text-cyan-300">{act.agentName}</span>
                    <span className="font-mono text-slate-400">{act.mode}</span>
                  </div>
                  <p className="text-white">{act.action}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
