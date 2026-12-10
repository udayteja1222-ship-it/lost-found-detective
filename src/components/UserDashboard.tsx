import React, { useMemo, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Cpu,
  Plus,
  RefreshCw,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { resendVerificationEmail } from '../lib/firebase.ts';
import { updateUserProfile } from '../services/firestoreService.ts';
import type {
  AiMatch,
  FoundItem,
  LostItem,
  NotificationItem,
  RecoveryRequest,
  UserProfile,
} from '../types/detective.ts';
import { ResilientImage } from './ResilientImage.tsx';

interface UserDashboardProps {
  profile: UserProfile;
  lostItems: LostItem[];
  foundItems: FoundItem[];
  matches: AiMatch[];
  notifications: NotificationItem[];
  recoveries: RecoveryRequest[];
  loading: boolean;
  onReportLost: () => void;
  onReportFound: () => void;
  onOpenAiCenter: () => void;
  onStartVerification: (match: AiMatch) => void;
  onConfirmHandover: (recovery: RecoveryRequest, party: 'owner' | 'finder') => void;
  onProfileUpdated: () => void;
}

export const UserDashboard: React.FC<UserDashboardProps> = ({
  profile,
  lostItems,
  foundItems,
  matches,
  notifications,
  recoveries,
  loading,
  onReportLost,
  onReportFound,
  onOpenAiCenter,
  onStartVerification,
  onConfirmHandover,
  onProfileUpdated,
}) => {
  const [editingProfile, setEditingProfile] = useState(false);
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [department, setDepartment] = useState(profile.campusDepartment || '');
  const [phone, setPhone] = useState(profile.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [statusNotice, setStatusNotice] = useState('');

  const myLost = useMemo(
    () => lostItems.filter((item) => item.reporterUid === profile.uid),
    [lostItems, profile.uid],
  );
  const myFound = useMemo(
    () => foundItems.filter((item) => item.reporterUid === profile.uid),
    [foundItems, profile.uid],
  );
  const recoveredCount = useMemo(
    () =>
      myLost.filter((i) => i.status === 'Recovered').length +
      myFound.filter((i) => i.status === 'Recovered').length,
    [myLost, myFound],
  );

  const chartBars = useMemo(() => {
    const total = Math.max(1, lostItems.length + foundItems.length);
    return [
      { label: 'Lost', count: lostItems.length, pct: Math.round((lostItems.length / total) * 100), color: 'bg-amber-400' },
      { label: 'Found', count: foundItems.length, pct: Math.round((foundItems.length / total) * 100), color: 'bg-cyan-400' },
      { label: 'Matches', count: matches.length, pct: Math.min(100, Math.round((matches.length / total) * 100)), color: 'bg-blue-500' },
      { label: 'Recovered', count: recoveries.filter((r) => r.status === 'Recovered').length, pct: Math.min(100, Math.round((recoveries.filter((r) => r.status === 'Recovered').length / total) * 100)), color: 'bg-emerald-400' },
    ];
  }, [lostItems.length, foundItems.length, matches.length, recoveries]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await updateUserProfile(profile.uid, {
        displayName: displayName.trim() || profile.displayName,
        campusDepartment: department.trim(),
        phone: phone.trim(),
      });
      setEditingProfile(false);
      setStatusNotice('Profile updated.');
      onProfileUpdated();
    } finally {
      setSavingProfile(false);
    }
  };

  const handleResendVerify = async () => {
    try {
      await resendVerificationEmail();
      setStatusNotice('Verification email sent to your inbox.');
    } catch (err) {
      setStatusNotice(err instanceof Error ? err.message : 'Unable to resend verification email.');
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-24 rounded-2xl bg-slate-900/80 border border-slate-800" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((k) => (
            <div key={k} className="h-28 rounded-2xl bg-slate-900/80 border border-slate-800" />
          ))}
        </div>
        <div className="h-64 rounded-2xl bg-slate-900/80 border border-slate-800" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header & Quick Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 border-b border-slate-800 pb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">
            Welcome back, {profile.displayName}
          </h1>
          <p className="text-sm text-slate-400 mt-1 flex flex-wrap items-center gap-2">
            <span className="capitalize">{profile.role}</span>
            <span aria-hidden="true">·</span>
            <span>{profile.email}</span>
            <span aria-hidden="true">·</span>
            <span className={profile.emailVerified ? 'text-emerald-400' : 'text-amber-300'}>
              {profile.emailVerified ? 'Verified Account' : 'Email Verification Pending'}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onReportLost}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-xs font-semibold text-white whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Report Lost Item
          </button>
          <button
            type="button"
            onClick={onReportFound}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-white whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Report Found Item
          </button>
          <button
            type="button"
            onClick={onOpenAiCenter}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-cyan-500/40 bg-cyan-950/20 hover:bg-cyan-950/40 text-xs font-semibold text-cyan-200 whitespace-nowrap shrink-0"
          >
            <Cpu className="w-4 h-4" />
            AI Control Center
          </button>
        </div>
      </div>

      {!profile.emailVerified && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-950/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-sm text-amber-200">
            Verify your campus email address before creating reports or claiming items.
          </p>
          <button
            type="button"
            onClick={handleResendVerify}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-xs font-semibold text-amber-200 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Resend Verification Email
          </button>
        </div>
      )}

      {statusNotice && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/25 px-4 py-3 text-sm text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{statusNotice}</span>
        </div>
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-800 bg-[#0B1120] p-5">
          <p className="text-xs text-slate-400">My Lost Reports</p>
          <p className="text-3xl font-bold text-white mt-2 font-mono tabular-nums">
            {myLost.length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-[#0B1120] p-5">
          <p className="text-xs text-slate-400">My Found Reports</p>
          <p className="text-3xl font-bold text-cyan-300 mt-2 font-mono tabular-nums">
            {myFound.length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-[#0B1120] p-5">
          <p className="text-xs text-slate-400">Potential AI Matches</p>
          <p className="text-3xl font-bold text-violet-300 mt-2 font-mono tabular-nums">
            {matches.length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-[#0B1120] p-5">
          <p className="text-xs text-slate-400">Recovered Items</p>
          <p className="text-3xl font-bold text-emerald-400 mt-2 font-mono tabular-nums">
            {recoveredCount}
          </p>
        </div>
      </div>

      {/* Matches + Campus Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Potential AI Matches */}
        <div className="lg:col-span-8 rounded-2xl border border-slate-800 bg-[#0B1120] p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-white">Potential AI Matches</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Ownership requires answering private verification questions—image similarity alone
                never approves recovery.
              </p>
            </div>
          </div>

          {matches.length === 0 ? (
            <div className="rounded-xl border border-slate-800/80 bg-[#060913] p-8 text-center space-y-3">
              <p className="text-sm font-medium text-white">No AI matches linked yet</p>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                File a lost or found report and the Match Coordinator will compare it against every
                active campus record.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {matches.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-slate-800 bg-[#060913] p-4 flex flex-col sm:flex-row gap-4 justify-between"
                >
                  <div className="flex gap-4">
                    <ResilientImage
                      src={m.foundImageUrl || m.lostImageUrl}
                      alt={m.foundItemName || m.lostItemName || 'Matched item'}
                      className="w-24 h-20 rounded-lg object-cover shrink-0"
                    />
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                        <span className="font-mono font-semibold text-cyan-300 tabular-nums">
                          {m.confidenceScore}% Match Confidence
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {m.analysisMode === 'gemini-ai'
                            ? 'Gemini Multimodal AI'
                            : 'Heuristic Fallback'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{m.status}</span>
                      </div>
                      <h3 className="text-sm font-semibold text-white">
                        {m.lostItemName || 'Lost Item'} ↔ {m.foundItemName || 'Found Item'}
                      </h3>
                      <p className="text-xs text-slate-300 leading-relaxed">{m.explanation}</p>
                      <div className="text-[11px] text-slate-400 font-mono tabular-nums flex flex-wrap gap-3 pt-1">
                        <span>Category: {m.categoryScore ?? 0}%</span>
                        <span>Description: {m.descriptionScore ?? 0}%</span>
                        <span>Location: {m.locationScore ?? 0}%</span>
                        <span>Time: {m.timeScore ?? 0}%</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex sm:flex-col items-end justify-end shrink-0">
                    {m.lostOwnerUid === profile.uid &&
                      (m.status === 'Matching' || m.status === 'Disputed') && (
                        <button
                          type="button"
                          onClick={() => onStartVerification(m)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white whitespace-nowrap shrink-0"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Verify Ownership
                        </button>
                      )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recovery Funnel Chart & Recommendations */}
        <div className="lg:col-span-4 space-y-6">
          <div className="rounded-2xl border border-slate-800 bg-[#0B1120] p-6 space-y-4">
            <h2 className="text-lg font-semibold text-white">Campus Pipeline Metrics</h2>
            <div className="space-y-3">
              {chartBars.map((bar) => (
                <div key={bar.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">{bar.label}</span>
                    <span className="font-mono tabular-nums text-slate-400">{bar.count}</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full ${bar.color} rounded-full transition-all`}
                      style={{ width: `${Math.max(6, bar.pct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#0B1120] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-white">Recent Alerts</h2>
              <Bell className="w-4 h-4 text-slate-400" />
            </div>
            {notifications.length === 0 ? (
              <p className="text-xs text-slate-400">No alerts yet.</p>
            ) : (
              <div className="space-y-3">
                {notifications.slice(0, 4).map((n) => (
                  <div
                    key={n.id}
                    className="text-xs border-b border-slate-800/70 pb-2.5 last:border-0 last:pb-0"
                  >
                    <p className="font-medium text-white">{n.title}</p>
                    <p className="text-slate-400 mt-0.5 line-clamp-2">{n.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Active Handovers / Recoveries */}
      {recoveries.length > 0 && (
        <div className="rounded-2xl border border-slate-800 bg-[#0B1120] p-6 space-y-4">
          <h2 className="text-lg font-semibold text-white">Approved Handovers &amp; Pickups</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {recoveries.map((rec) => {
              const isOwner = rec.ownerUid === profile.uid;
              const isFinder = rec.finderUid === profile.uid;
              const myConfirmed = isOwner ? rec.ownerConfirmed : rec.finderConfirmed;

              return (
                <div
                  key={rec.id}
                  className="rounded-xl border border-slate-800 bg-[#060913] p-5 space-y-3"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-emerald-400">{rec.status}</span>
                    <span className="font-mono text-slate-400">
                      Owner: {rec.ownerConfirmed ? 'Confirmed' : 'Pending'} · Finder:{' '}
                      {rec.finderConfirmed ? 'Confirmed' : 'Pending'}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-white">
                    Pickup Location: {rec.pickupLocation}
                  </p>
                  <p className="text-xs text-slate-300">{rec.pickupInstructions}</p>

                  {rec.status !== 'Recovered' && (isOwner || isFinder) && !myConfirmed && (
                    <button
                      type="button"
                      onClick={() => onConfirmHandover(rec, isOwner ? 'owner' : 'finder')}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white"
                    >
                      <UserCheck className="w-4 h-4" />
                      Confirm Successful Handover
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* My Reported Items */}
      <div className="rounded-2xl border border-slate-800 bg-[#0B1120] p-6 space-y-4">
        <h2 className="text-lg font-semibold text-white">My Reported Items</h2>
        {myLost.length === 0 && myFound.length === 0 ? (
          <p className="text-sm text-slate-400">
            You have not submitted any lost or found reports yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-xs text-slate-400">
                  <th className="py-2.5 pr-4 font-medium">Type</th>
                  <th className="py-2.5 pr-4 font-medium">Item</th>
                  <th className="py-2.5 pr-4 font-medium">Category</th>
                  <th className="py-2.5 pr-4 font-medium">Location</th>
                  <th className="py-2.5 pr-4 font-medium">AI Analysis</th>
                  <th className="py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {myLost.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-900/50">
                    <td className="py-3 pr-4 text-xs text-amber-300 font-medium">Lost</td>
                    <td className="py-3 pr-4 font-medium text-white">{item.itemName}</td>
                    <td className="py-3 pr-4 text-slate-300">{item.category}</td>
                    <td className="py-3 pr-4 text-slate-400">{item.lastSeenLocation}</td>
                    <td className="py-3 pr-4 text-xs text-slate-400">
                      {item.aiMode === 'gemini-ai' ? 'Gemini AI' : 'Heuristic'}
                    </td>
                    <td className="py-3 text-xs font-medium text-cyan-300">{item.status}</td>
                  </tr>
                ))}
                {myFound.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-900/50">
                    <td className="py-3 pr-4 text-xs text-cyan-300 font-medium">Found</td>
                    <td className="py-3 pr-4 font-medium text-white">{item.itemName}</td>
                    <td className="py-3 pr-4 text-slate-300">{item.category}</td>
                    <td className="py-3 pr-4 text-slate-400">{item.foundLocation}</td>
                    <td className="py-3 pr-4 text-xs text-slate-400">
                      {item.aiMode === 'gemini-ai' ? 'Gemini AI' : 'Heuristic'}
                    </td>
                    <td className="py-3 text-xs font-medium text-emerald-300">{item.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Profile Settings */}
      <div className="rounded-2xl border border-slate-800 bg-[#0B1120] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">Campus Profile</h2>
          <button
            type="button"
            onClick={() => setEditingProfile((p) => !p)}
            className="text-xs font-semibold text-blue-400 hover:text-blue-300"
          >
            {editingProfile ? 'Cancel' : 'Edit Profile'}
          </button>
        </div>

        {editingProfile ? (
          <form onSubmit={handleSaveProfile} className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Display Name"
              className="px-3.5 py-2.5 rounded-xl bg-[#060913] border border-slate-800 text-sm text-white"
            />
            <input
              type="text"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              placeholder="Department (e.g. Computer Science)"
              className="px-3.5 py-2.5 rounded-xl bg-[#060913] border border-slate-800 text-sm text-white"
            />
            <div className="flex gap-2">
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Phone (optional)"
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#060913] border border-slate-800 text-sm text-white"
              />
              <button
                type="submit"
                disabled={savingProfile}
                className="px-4 py-2.5 rounded-xl bg-blue-600 text-xs font-semibold text-white whitespace-nowrap shrink-0"
              >
                {savingProfile ? 'Saving...' : 'Save'}
              </button>
            </div>
          </form>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
            <div>
              <p className="text-xs text-slate-400">Name</p>
              <p className="text-white mt-0.5">{profile.displayName}</p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Department</p>
              <p className="text-white mt-0.5">{profile.campusDepartment || 'Not specified'}</p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Contact Phone</p>
              <p className="text-white mt-0.5">{profile.phone || 'Not specified'}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
