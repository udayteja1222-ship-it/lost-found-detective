import React, { useState } from 'react';
import { Bell, Check, CheckCheck } from 'lucide-react';
import { markNotificationRead } from '../services/firestoreService.ts';
import type { NotificationItem } from '../types/detective.ts';

interface NotificationCenterProps {
  notifications: NotificationItem[];
  onUpdated: () => void;
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  notifications,
  onUpdated,
}) => {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const visible =
    filter === 'unread' ? notifications.filter((n) => !n.read) : notifications;
  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleMarkRead = async (id: string) => {
    setBusyId(id);
    try {
      await markNotificationRead(id);
      onUpdated();
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAll = async () => {
    const unread = notifications.filter((n) => !n.read);
    await Promise.all(unread.map((n) => markNotificationRead(n.id)));
    onUpdated();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-white">Notification Center</h1>
          <p className="text-sm text-slate-400 mt-1 tabular-nums">
            {unreadCount} unread alert{unreadCount === 1 ? '' : 's'} across AI matches,
            verification requests, and recovery handovers.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0B1120] border border-slate-800">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium ${
                filter === 'all' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              All ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('unread')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium ${
                filter === 'unread' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Unread ({unreadCount})
            </button>
          </div>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAll}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-700 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <CheckCheck className="w-4 h-4 text-cyan-300" />
              Mark All Read
            </button>
          )}
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-[#0B1120] p-12 text-center space-y-2">
          <Bell className="w-8 h-8 text-slate-500 mx-auto" />
          <p className="text-sm font-medium text-white">No notifications to display</p>
          <p className="text-xs text-slate-400">
            Match alerts, verification approvals, and handover updates will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((n) => (
            <div
              key={n.id}
              className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                n.read
                  ? 'border-slate-800/80 bg-[#0B1120]/60'
                  : 'border-blue-500/40 bg-[#0D1630]'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <span className="capitalize text-cyan-300 font-medium">
                    {n.type.replace('_', ' ')}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{n.read ? 'Read' : 'Unread'}</span>
                </div>
                <p className="text-sm font-semibold text-white">{n.title}</p>
                <p className="text-xs text-slate-300 leading-relaxed">{n.message}</p>
              </div>

              {!n.read && (
                <button
                  type="button"
                  disabled={busyId === n.id}
                  onClick={() => handleMarkRead(n.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  Mark Read
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
