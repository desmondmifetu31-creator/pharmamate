import { type ReactNode } from 'react';
import {
  Bell,
  CalendarCheck2,
  History,
  LogOut,
  PhoneCall,
  Pill,
  Settings,
  Stethoscope,
} from 'lucide-react';
import { type Prescription, type UserProfile } from '../../types/medication';
import { PWAInstallButton } from '../PWAInstallButton';

export type PatientTab = 'schedule' | 'prescriptions' | 'assistant' | 'history' | 'help';

interface PatientWorkspaceProps {
  profile: UserProfile;
  activeTab: PatientTab;
  onSelectTab: (tab: PatientTab) => void;
  notificationCount: number;
  primaryPharmacistRx: Prescription | null;
  onOpenNotifications: () => void;
  onOpenProfile: () => void;
  onSignOut: () => void;
  onCallPharmacist: (rx: Prescription | null) => void;
  children: ReactNode;
}

const TABS: { id: PatientTab; label: string; shortLabel: string; icon: typeof CalendarCheck2 }[] = [
  { id: 'schedule', label: 'Today', shortLabel: 'Today', icon: CalendarCheck2 },
  { id: 'prescriptions', label: 'Medicines', shortLabel: 'Meds', icon: Pill },
  { id: 'assistant', label: 'Assistant', shortLabel: 'Ask', icon: Stethoscope },
  { id: 'history', label: 'History', shortLabel: 'History', icon: History },
  { id: 'help', label: 'Call & Help', shortLabel: 'Help', icon: PhoneCall },
];

export function PatientWorkspace({
  profile,
  activeTab,
  onSelectTab,
  notificationCount,
  primaryPharmacistRx,
  onOpenNotifications,
  onOpenProfile,
  onSignOut,
  onCallPharmacist,
  children,
}: PatientWorkspaceProps) {
  return (
    <div className="min-h-screen bg-[#F2F7F5] text-[#0F172A] flex flex-col overflow-x-clip">
      {/* Compact Mobile-First Patient Header (fits cleanly on 360px+ phones) */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E2E8F0] pt-[env(safe-area-inset-top)] no-print">
        <div className="max-w-4xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={`${import.meta.env.BASE_URL}icon.svg`}
              alt="Pharmamate"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl shrink-0"
            />
            <div className="min-w-0">
              <p className="font-display text-base sm:text-lg font-bold tracking-tight text-[#0F172A] leading-tight truncate">
                Pharmamate
              </p>
              <p className="hidden sm:block text-xs font-medium text-[#15803D] truncate">
                Patient Home · {profile.displayName.split(' ')[0]}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <PWAInstallButton
              variant="compact"
              className="hidden sm:inline-flex h-11 rounded-xl border"
            />

            <button
              type="button"
              onClick={() => onCallPharmacist(primaryPharmacistRx)}
              aria-label="Call Pharmacist"
              className="h-11 px-3 sm:px-4 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              <PhoneCall className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
              <span>Call</span>
            </button>

            <button
              type="button"
              onClick={onOpenNotifications}
              aria-label="Open reminders and alerts"
              className="relative h-11 min-w-11 px-2.5 inline-flex items-center justify-center gap-1 rounded-xl bg-white border border-[#CBD5E1] hover:bg-[#F8FAFC] text-[#0F172A] text-sm font-semibold transition-colors cursor-pointer"
            >
              <Bell className="w-5 h-5 text-[#475569]" />
              {notificationCount > 0 && (
                <span className="font-mono text-xs font-bold text-[#B91C1C] tabular-nums">
                  {notificationCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenProfile}
              aria-label="Open profile settings"
              className="h-11 w-11 inline-flex items-center justify-center rounded-xl bg-white border border-[#CBD5E1] hover:bg-[#F8FAFC] text-[#334155] transition-colors cursor-pointer"
            >
              <Settings className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={onSignOut}
              aria-label="Sign out"
              title="Sign out"
              className="hidden md:inline-flex h-11 px-3 items-center gap-1.5 rounded-xl bg-white border border-[#CBD5E1] hover:bg-red-50 hover:border-red-200 hover:text-[#B91C1C] text-[#334155] text-sm font-semibold transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Focused, Calm Reading Viewport with Safe Bottom Clearance */}
      <main className="flex-1 w-full max-w-3xl mx-auto px-3 sm:px-6 pt-3.5 sm:pt-6 pb-[calc(5.25rem+env(safe-area-inset-bottom))]">
        {children}
      </main>

      {/* Compact Sticky Bottom 5-Tab Bar with Safe-Area Padding */}
      <nav
        aria-label="Patient navigation"
        className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#E2E8F0] pb-[env(safe-area-inset-bottom)] no-print"
      >
        <div className="max-w-3xl mx-auto px-1 sm:px-4 h-16 grid grid-cols-5 gap-0.5 sm:gap-2 items-center">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                aria-current={active ? 'page' : undefined}
                className={`h-13 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-all active:scale-95 cursor-pointer min-w-0 ${
                  active
                    ? 'bg-[#DCFCE7] text-[#15803D]'
                    : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span className="text-[11px] sm:text-xs font-semibold leading-none whitespace-nowrap truncate max-w-full px-0.5">
                  <span className="sm:hidden">{tab.shortLabel}</span>
                  <span className="hidden sm:inline">{tab.label}</span>
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
