import { type ReactNode } from 'react';
import {
  Bell,
  CalendarCheck2,
  History,
  PhoneCall,
  Pill,
  Settings,
  Stethoscope,
} from 'lucide-react';
import { type Prescription, type UserProfile } from '../../types/medication';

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
  { id: 'help', label: 'Help', shortLabel: 'Help', icon: PhoneCall },
];

export function PatientWorkspace({
  profile,
  activeTab,
  onSelectTab,
  notificationCount,
  primaryPharmacistRx,
  onOpenNotifications,
  onOpenProfile,
  onCallPharmacist,
  children,
}: PatientWorkspaceProps) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-[#ECF6F3] via-[#F4F8F7] to-[#E5F1EE] text-[#0F172A] flex flex-col overflow-x-clip">
      {/* Minimal Frosted Liquid Glass Header */}
      <header className="sticky top-0 z-30 bg-white/70 backdrop-blur-2xl border-b border-white/70 pt-[env(safe-area-inset-top)] no-print">
        <div className="max-w-3xl mx-auto px-3.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={`${import.meta.env.BASE_URL}icon.svg`}
              alt="Pharmamate"
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl shrink-0"
            />
            <div className="min-w-0">
              <p className="font-display text-base sm:text-lg font-bold tracking-tight text-[#0F172A] leading-tight truncate">
                Pharmamate
              </p>
              <p className="hidden sm:block text-xs font-medium text-[#0F766E]/80 truncate">
                {profile.displayName.split(' ')[0]}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onCallPharmacist(primaryPharmacistRx)}
              aria-label="Call Pharmacist"
              className="liquid-press h-10 px-3.5 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#15803D] hover:bg-[#166534] text-white text-xs sm:text-sm font-semibold shadow-[0_6px_18px_-6px_rgba(21,128,61,0.55)] whitespace-nowrap cursor-pointer"
            >
              <PhoneCall className="w-4 h-4 shrink-0" />
              <span>Call</span>
            </button>

            <button
              type="button"
              onClick={onOpenNotifications}
              aria-label="Open reminders and alerts"
              className="liquid-press glass-pill relative h-10 min-w-10 px-2.5 inline-flex items-center justify-center gap-1 rounded-full text-[#0F172A] text-xs font-semibold cursor-pointer"
            >
              <Bell className="w-4.5 h-4.5 text-[#475569]" />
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
              className="liquid-press glass-pill h-10 w-10 inline-flex items-center justify-center rounded-full text-[#334155] cursor-pointer"
            >
              <Settings className="w-4.5 h-4.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Calm Main Content */}
      <main className="flex-1 w-full max-w-3xl mx-auto px-3.5 sm:px-6 pt-4 sm:pt-6 pb-[calc(5.75rem+env(safe-area-inset-bottom))]">
        {children}
      </main>

      {/* Floating Apple Liquid Glass Bottom Navigation */}
      <nav
        aria-label="Patient navigation"
        className="fixed bottom-2 inset-x-2.5 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:w-full sm:max-w-lg z-30 glass-surface rounded-3xl pb-[env(safe-area-inset-bottom)] no-print"
      >
        <div className="px-1.5 h-16 grid grid-cols-5 gap-0.5 items-center">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                aria-current={active ? 'page' : undefined}
                className={`liquid-press h-12 rounded-2xl flex flex-col items-center justify-center gap-0.5 cursor-pointer min-w-0 ${
                  active
                    ? 'bg-[#0F766E]/12 text-[#0F766E]'
                    : 'text-[#475569] hover:bg-white/60 hover:text-[#0F172A]'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span className="text-[11px] font-semibold leading-none whitespace-nowrap truncate max-w-full px-0.5">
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
