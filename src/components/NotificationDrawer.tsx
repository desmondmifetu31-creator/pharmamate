import { AlertCircle, Bell, Clock, FileText, RefreshCw, X } from 'lucide-react';
import type { AppNotification } from '../types/medication';

interface NotificationDrawerProps {
  open: boolean;
  notifications: AppNotification[];
  browserNotifPermission: NotificationPermission | 'unsupported';
  notificationsEnabled: boolean;
  pushActive: boolean;
  onEnableNotifications: () => void;
  onSendTestPush: () => void;
  onSelectNotification: (notif: AppNotification) => void;
  onClose: () => void;
}

export function NotificationDrawer({
  open,
  notifications,
  browserNotifPermission,
  notificationsEnabled,
  pushActive,
  onEnableNotifications,
  onSendTestPush,
  onSelectNotification,
  onClose,
}: NotificationDrawerProps) {
  if (!open) return null;

  const getIcon = (kind: AppNotification['kind']) => {
    switch (kind) {
      case 'missed':
        return <AlertCircle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />;
      case 'due_soon':
        return <Clock className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />;
      case 'refill':
        return <RefreshCw className="w-4 h-4 text-[#0F766E] shrink-0 mt-0.5" />;
      case 'prescription':
        return <FileText className="w-4 h-4 text-[#0F766E] shrink-0 mt-0.5" />;
      default:
        return <Bell className="w-4 h-4 text-[#475569] shrink-0 mt-0.5" />;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="absolute inset-0 bg-[#0F172A]/25"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="relative w-full max-w-sm bg-white border-l border-[#E2E8F0] h-dvh pb-[env(safe-area-inset-bottom)] flex flex-col">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Alerts &amp; Reminders
            </h2>
            <p className="text-xs text-[#64748B] tabular-nums">
              {notifications.length} active {notifications.length === 1 ? 'item' : 'items'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notifications"
            className="p-2 text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-4 border-b border-[#E2E8F0] bg-[#F7F9FA]">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#0F172A]">Background dose reminders</p>
              <p className="text-[11px] text-[#64748B] mt-0.5">
                {browserNotifPermission === 'unsupported'
                  ? 'Not supported in this browser'
                  : browserNotifPermission === 'denied'
                    ? 'Blocked in browser settings'
                    : notificationsEnabled && browserNotifPermission === 'granted' && pushActive
                      ? 'Active even when this tab is closed'
                      : notificationsEnabled && browserNotifPermission === 'granted'
                        ? 'Enabled for open tab — tap to activate background push'
                        : 'Receive alerts on your device when doses are due'}
              </p>
            </div>
            {browserNotifPermission !== 'unsupported' &&
              browserNotifPermission !== 'denied' &&
              (notificationsEnabled && browserNotifPermission === 'granted' && pushActive ? (
                <button
                  type="button"
                  onClick={onSendTestPush}
                  className="px-3 py-1.5 text-xs font-medium text-[#0F766E] bg-white border border-[#99F6E4] hover:bg-[#F0FDFA] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Test
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onEnableNotifications}
                  className="px-3 py-1.5 text-xs font-medium text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Enable
                </button>
              ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#E2E8F0]">
          {notifications.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <Bell className="w-6 h-6 text-[#94A3B8] mx-auto mb-2" />
              <p className="text-sm font-medium text-[#0F172A]">All caught up</p>
              <p className="text-xs text-[#64748B] mt-1">
                Missed doses, upcoming reminders, and refill updates will appear here.
              </p>
            </div>
          ) : (
            notifications.map((notif) => (
              <button
                key={notif.id}
                type="button"
                onClick={() => {
                  onSelectNotification(notif);
                  onClose();
                }}
                className="w-full text-left px-6 py-4 hover:bg-[#F8FAFC] transition-colors flex items-start gap-3 cursor-pointer"
              >
                {getIcon(notif.kind)}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-[#0F172A]">{notif.title}</p>
                  <p className="text-xs text-[#475569] mt-0.5 leading-relaxed">{notif.detail}</p>
                  <p className="text-[11px] font-mono text-[#64748B] mt-1.5 tabular-nums">
                    {notif.timestampLabel}
                  </p>
                </div>
              </button>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}
