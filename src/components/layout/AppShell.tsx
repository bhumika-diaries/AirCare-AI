import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  CalendarClock,
  Home,
  LayoutDashboard,
  Leaf,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  Moon,
  Settings,
  Sun,
  Users,
  Wind,
  X,
} from 'lucide-react';
import { useAirCare } from '../../context/AirCareContext';
import { classifyAqi } from '../../lib/aqiUtils';
import type { NavSection } from '../../types/aircare';

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'air-quality', label: 'Air Quality', icon: Activity },
  { id: 'planner', label: 'Smart Daily Planner', icon: CalendarClock },
  { id: 'indoor-guide', label: 'Indoor Air Guide', icon: Home },
  { id: 'assistant', label: 'AI Assistant', icon: MessageSquare },
  { id: 'alternatives', label: 'Sustainable Alternatives', icon: Leaf },
  { id: 'impact', label: 'Impact Tracker', icon: BarChart3 },
  { id: 'community', label: 'Community', icon: Users },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    user,
    profile,
    activeSection,
    setActiveSection,
    activeLocation,
    airQuality,
    airQualityLoading,
    theme,
    toggleTheme,
    notifications,
    markAllNotificationsRead,
    markNotificationRead,
    signOut,
  } = useAirCare();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const aqiBand = classifyAqi(airQuality?.aqi.value ?? null, airQuality?.aqi.scale ?? null);

  const initials = (profile?.displayName || user?.displayName || user?.email || 'AC')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleNavSelect = (id: NavSection) => {
    setActiveSection(id);
    setMobileNavOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#F7F8F4] dark:bg-[#0F1714] text-[#24312B] dark:text-[#EDF2EE] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white dark:bg-[#131E1A] border-r border-[#E2E8E1] dark:border-[#20312A] z-30">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-[#EAEFEA] dark:border-[#1E2E27]">
          <div className="w-8 h-8 rounded-lg bg-[#174C3A] text-[#D7E8A8] flex items-center justify-center shrink-0">
            <Wind className="w-4 h-4" />
          </div>
          <span className="font-display font-semibold text-base tracking-tight whitespace-nowrap">
            AirCare AI
          </span>
        </div>

        <nav aria-label="Primary navigation" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavSelect(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors text-left whitespace-nowrap ${
                  isActive
                    ? 'bg-[#174C3A] text-white dark:bg-[#215946] dark:text-[#EDF2EE]'
                    : 'text-[#4B5C54] dark:text-[#9CB0A5] hover:bg-[#F1F5F0] dark:hover:bg-[#1A2923] hover:text-[#24312B] dark:hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#EAEFEA] dark:border-[#1E2E27] text-xs text-[#64756D] dark:text-[#89A094]">
          <p className="font-medium text-[#24312B] dark:text-[#DDE7E1]">Breathe Better. Live Smarter.</p>
          <p className="mt-0.5 truncate">
            {activeLocation ? `${activeLocation.name}${activeLocation.country ? `, ${activeLocation.country}` : ''}` : 'No location selected'}
          </p>
        </div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/45"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[82vw] bg-white dark:bg-[#131E1A] h-full flex flex-col border-r border-[#E2E8E1] dark:border-[#20312A] z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-[#EAEFEA] dark:border-[#1E2E27]">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#174C3A] text-[#D7E8A8] flex items-center justify-center">
                  <Wind className="w-4 h-4" />
                </div>
                <span className="font-display font-semibold text-base">AirCare AI</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 rounded-lg text-[#56675F] hover:bg-[#F1F5F0] dark:hover:bg-[#1C2C26]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavSelect(item.id)}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors text-left ${
                      isActive
                        ? 'bg-[#174C3A] text-white'
                        : 'text-[#4B5C54] dark:text-[#9CB0A5] hover:bg-[#F1F5F0] dark:hover:bg-[#1A2923]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-20 h-16 bg-[#F7F8F4]/95 dark:bg-[#0F1714]/95 backdrop-blur-sm border-b border-[#E2E8E1] dark:border-[#20312A] px-4 sm:px-6 flex items-center justify-between gap-4">
          {/* Left: Mobile Menu + Current Location & Live AQI Indicator */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg text-[#3B4B43] dark:text-[#C0D2C8] hover:bg-[#E9EFE8] dark:hover:bg-[#1A2A24]"
            >
              <Menu className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setActiveSection('air-quality')}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-[#EAEFE9] dark:hover:bg-[#1A2923] transition-colors min-w-0 text-left"
              title="View air quality details or switch location"
            >
              <MapPin className="w-4 h-4 text-[#174C3A] dark:text-[#A7C9AE] shrink-0" />
              <span className="text-sm font-medium truncate max-w-[140px] sm:max-w-[220px]">
                {activeLocation?.name || profile?.city || 'Select Location'}
              </span>
            </button>

            <span aria-hidden="true" className="hidden sm:inline text-[#C5D0C5] dark:text-[#2F443B]">
              /
            </span>

            <button
              type="button"
              onClick={() => setActiveSection('air-quality')}
              className="hidden sm:flex items-center gap-2 text-xs whitespace-nowrap shrink-0 hover:opacity-80 transition-opacity"
            >
              {airQualityLoading ? (
                <span className="text-[#64756D] dark:text-[#90A69B]">Updating AQI...</span>
              ) : airQuality?.aqi.value !== null && airQuality?.aqi.value !== undefined ? (
                <>
                  <span className={`font-mono font-semibold tabular-nums ${aqiBand.textColorClass}`}>
                    {airQuality.aqi.scale === 'european_aqi' ? 'EAQI' : 'US AQI'}{' '}
                    {airQuality.aqi.value}
                  </span>
                  <span aria-hidden="true" className="text-[#9AA9A0]">
                    ·
                  </span>
                  <span className="text-[#52625A] dark:text-[#A3B6AC]">{aqiBand.label}</span>
                </>
              ) : airQuality?.pollutants.pm25.value !== null &&
                airQuality?.pollutants.pm25.value !== undefined ? (
                <span className="font-mono font-medium tabular-nums text-[#35463E] dark:text-[#C5D6CD]">
                  PM2.5 {airQuality.pollutants.pm25.value} {airQuality.pollutants.pm25.unit}
                </span>
              ) : (
                <span className="text-[#64756D] dark:text-[#90A69B]">AQI Unavailable</span>
              )}
            </button>
          </div>

          {/* Right: Notifications, Theme Toggle, Profile Menu */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Notifications */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setProfileMenuOpen(false);
                }}
                aria-label="Notifications"
                className="relative p-2.5 rounded-lg text-[#45564E] dark:text-[#A7BBB0] hover:bg-[#EAEFE9] dark:hover:bg-[#1B2B25] transition-colors"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#174C3A] dark:bg-[#D7E8A8] text-white dark:text-[#174C3A] text-[10px] font-mono font-semibold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#263931] shadow-xl overflow-hidden z-40">
                  <div className="px-4 py-3 border-b border-[#EAEFEA] dark:border-[#20312A] flex items-center justify-between">
                    <span className="text-sm font-semibold">Notifications</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllNotificationsRead}
                        className="text-xs font-medium text-[#174C3A] dark:text-[#A7C9AE] hover:underline"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-[#EEF2ED] dark:divide-[#1F2F28]">
                    {notifications.length === 0 ? (
                      <p className="p-5 text-xs text-[#64756D] dark:text-[#90A69B] text-center">
                        No active alerts. You are up to date.
                      </p>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            markNotificationRead(n.id);
                            if (n.targetSection) setActiveSection(n.targetSection);
                            setNotifOpen(false);
                          }}
                          className={`w-full text-left p-4 hover:bg-[#F5F8F4] dark:hover:bg-[#1B2A24] transition-colors ${
                            !n.read ? 'bg-[#F8FAF6] dark:bg-[#17241F]' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-xs font-semibold text-[#24312B] dark:text-[#EDF2EE]">
                              {n.title}
                            </span>
                            {!n.read && (
                              <span className="text-[11px] font-medium text-[#174C3A] dark:text-[#D7E8A8]">
                                New
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#55665E] dark:text-[#9CB0A5] leading-relaxed">
                            {n.message}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="p-2.5 rounded-lg text-[#45564E] dark:text-[#A7BBB0] hover:bg-[#EAEFE9] dark:hover:bg-[#1B2B25] transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* User Profile Menu */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen((o) => !o);
                  setNotifOpen(false);
                }}
                aria-label="Open account menu"
                className="flex items-center gap-2.5 pl-1.5 pr-2.5 py-1.5 rounded-xl hover:bg-[#EAEFE9] dark:hover:bg-[#1B2B25] transition-colors"
              >
                <div className="w-8 h-8 rounded-lg bg-[#174C3A] dark:bg-[#235946] text-[#D7E8A8] text-xs font-semibold flex items-center justify-center">
                  {initials}
                </div>
                <span className="hidden md:inline text-sm font-medium max-w-[120px] truncate">
                  {profile?.displayName || user?.displayName || 'Account'}
                </span>
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-60 rounded-2xl bg-white dark:bg-[#15201C] border border-[#DCE3DB] dark:border-[#263931] shadow-xl overflow-hidden z-40">
                  <div className="px-4 py-3 border-b border-[#EAEFEA] dark:border-[#20312A]">
                    <p className="text-sm font-semibold truncate">
                      {profile?.displayName || user?.displayName || 'AirCare Member'}
                    </p>
                    <p className="text-xs text-[#64756D] dark:text-[#90A69B] truncate">
                      {user?.email}
                    </p>
                  </div>
                  <div className="p-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSection('settings');
                        setProfileMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[#36473F] dark:text-[#C5D6CD] hover:bg-[#F2F5F0] dark:hover:bg-[#1C2C26]"
                    >
                      <Settings className="w-4 h-4" />
                      Profile &amp; Preferences
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        void signOut();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[#991B1B] dark:text-[#FCA5A5] hover:bg-[#FCECEC] dark:hover:bg-[#38181A]"
                    >
                      <LogOut className="w-4 h-4" />
                      Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
