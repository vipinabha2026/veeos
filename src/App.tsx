import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { AiCopilotModal } from './components/AiCopilotModal';
import { AuthGateView } from './components/AuthGateView';
import { useAuth } from './context/AuthContext';
import { AssetsView } from './components/AssetsView';
import { BlueprintView } from './components/BlueprintView';
import { CalendarView } from './components/CalendarView';
import { CareerView } from './components/CareerView';
import { CommandPalette } from './components/CommandPalette';
import { CloudSyncModal } from './components/CloudSyncModal';
import { DashboardView } from './components/DashboardView';
import { FinanceView } from './components/FinanceView';
import { FocusSprintBar } from './components/FocusSprintBar';
import { IntegrationsView } from './components/IntegrationsView';
import { MarriedLifeTravelView } from './components/MarriedLifeTravelView';
import { NotesView } from './components/NotesView';
import { OmniCaptureModal } from './components/OmniCaptureModal';
import { OnboardingWizardModal } from './components/OnboardingWizardModal';
import { ReportsView } from './components/ReportsView';
import { SettingsView, type SettingsSection } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { SpacesView } from './components/SpacesView';
import { StartupsView } from './components/StartupsView';
import { TopHeader, type SidebarDisplayMode } from './components/TopHeader';
import { UndoToast } from './components/UndoToast';
import { VaultView } from './components/VaultView';
import { WeeklyResetView } from './components/WeeklyResetView';
import { AuthProvider } from './context/AuthContext';
import { CadenceProvider, useCadence } from './context/CadenceContext';
import { MODE_ALLOWED_VIEWS, PARTNER_ALLOWED_VIEWS } from './components/TopHeader';
import { zoneToAppMode } from './utils/zoneFirewall';
import type { ViewId } from './types/cadence';

const SIDEBAR_PREF_KEY = 'cadence_sidebar_pref_v1';
const ACTIVE_VIEW_STORAGE_KEY = 'veeos_active_view_v1';

function readInitialView(): ViewId {
  try {
    const rawHash = window.location.hash.replace(/^#/, '');
    const hash = (rawHash === 'career' ? 'startups' : rawHash) as ViewId;
    if (MODE_ALLOWED_VIEWS.all.includes(hash)) {
      return hash;
    }
    const rawSaved = localStorage.getItem(ACTIVE_VIEW_STORAGE_KEY);
    const saved = (rawSaved === 'career' ? 'startups' : rawSaved) as ViewId | null;
    if (saved && MODE_ALLOWED_VIEWS.all.includes(saved)) {
      return saved;
    }
  } catch {
    // ignore
  }
  return 'dashboard';
}

function CadenceShell() {
  const { state, activeSprintTaskId } = useCadence();
  const [rawActiveView, setRawActiveView] = useState<ViewId>(readInitialView);
  const [searchOpen, setSearchOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [omniOpen, setOmniOpen] = useState(false);
  const [cloudSyncOpen, setCloudSyncOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<
    SettingsSection | undefined
  >(undefined);
  const [openTaskModalFromShortcut, setOpenTaskModalFromShortcut] =
    useState(false);

  const allowedViews = state.partnerMode
    ? PARTNER_ALLOWED_VIEWS
    : MODE_ALLOWED_VIEWS[zoneToAppMode(state.activeZone)];
  const activeView: ViewId = allowedViews.includes(rawActiveView)
    ? rawActiveView
    : 'dashboard';
  const setActiveView = setRawActiveView;

  const handleSelectView = (view: ViewId) => {
    setSettingsSection(undefined);
    setRawActiveView(view);
  };

  const [sidebarMode, setSidebarMode] = useState<SidebarDisplayMode>(() => {
    try {
      const raw = localStorage.getItem(SIDEBAR_PREF_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { mode?: SidebarDisplayMode };
        if (
          parsed.mode === 'expanded' ||
          parsed.mode === 'minimized' ||
          parsed.mode === 'hidden'
        ) {
          return parsed.mode;
        }
      }
    } catch {
      // ignore
    }
    return 'expanded';
  });

  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    try {
      const raw = localStorage.getItem(SIDEBAR_PREF_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { width?: number };
        if (typeof parsed.width === 'number') {
          return Math.min(340, Math.max(200, parsed.width));
        }
      }
    } catch {
      // ignore
    }
    return 248;
  });

  useEffect(() => {
    try {
      localStorage.setItem(
        SIDEBAR_PREF_KEY,
        JSON.stringify({ mode: sidebarMode, width: sidebarWidth })
      );
    } catch {
      // ignore
    }
  }, [sidebarMode, sidebarWidth]);

  const isOnboardingVisible =
    onboardingOpen || state.settings.onboardingCompleted === false;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOmniOpen((prev) => !prev);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setSidebarMode((prev) =>
          prev === 'expanded'
            ? 'minimized'
            : prev === 'minimized'
              ? 'hidden'
              : 'expanded'
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    try {
      localStorage.setItem(ACTIVE_VIEW_STORAGE_KEY, activeView);
      const nextHash = `#${activeView}`;
      if (window.location.hash !== nextHash) {
        window.history.replaceState(null, '', nextHash);
      }
    } catch {
      // ignore
    }
  }, [activeView]);

  const desktopPaddingPx =
    sidebarMode === 'hidden'
      ? 0
      : sidebarMode === 'minimized'
        ? 72
        : sidebarWidth;

  return (
    <div
      className="relative min-h-screen bg-[#F7F8FB] text-[#111827]"
      style={
        { '--cadence-sidebar-offset': `${desktopPaddingPx}px` } as React.CSSProperties
      }
    >
      <Sidebar
        activeView={activeView}
        onSelectView={handleSelectView}
        onOpenSearch={() => setSearchOpen(true)}
        sidebarMode={sidebarMode}
        sidebarWidth={sidebarWidth}
        onChangeSidebarMode={setSidebarMode}
        onChangeSidebarWidth={setSidebarWidth}
      />

      <div className="lg:pl-[var(--cadence-sidebar-offset)] lg:transition-[padding-left] lg:duration-150">
        <TopHeader
          activeView={activeView}
          onSelectView={handleSelectView}
          onOpenSearch={() => setSearchOpen(true)}
          onOpenAi={() => setAiOpen(true)}
          onOpenQuickAdd={() => setOmniOpen(true)}
          sidebarMode={sidebarMode}
          onChangeSidebarMode={setSidebarMode}
        />
        <main
          className={`mx-auto max-w-[1440px] px-3 py-3 sm:px-6 lg:px-6 ${
            activeSprintTaskId ? 'pb-32' : 'pb-24 md:pb-6'
          }`}
        >
          <div className={activeView === 'notes' ? '' : 'rounded-[22px] border border-[#E5E7EB] bg-white/75 p-4 sm:p-6'}>
          <AnimatePresence mode="wait">
            <motion.div
              key={activeView}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
            >
          {activeView === 'dashboard' && (
            <DashboardView
              onNavigate={handleSelectView}
              onOpenRunningLateSettings={() => {
                setSettingsSection('profile');
                setActiveView('settings');
              }}
              openTaskModalExternal={openTaskModalFromShortcut}
              onCloseTaskModalExternal={() =>
                setOpenTaskModalFromShortcut(false)
              }
            />
          )}
          {activeView === 'calendar' && <CalendarView />}
          {activeView === 'notes' && <NotesView onNavigate={setActiveView} />}
          {activeView === 'reports' && <ReportsView />}
          {activeView === 'startups' && (
            <StartupsView
              onOpenProjectSettings={() => {
                setSettingsSection('options');
                setActiveView('settings');
              }}
            />
          )}
          {activeView === 'career' && <CareerView />}
          {activeView === 'finance' && (
            <FinanceView
              onOpenIncomeSettings={() => {
                setSettingsSection('income');
                setActiveView('settings');
              }}
            />
          )}
          {activeView === 'assets' && <AssetsView />}
          {activeView === 'vault' && <VaultView />}
          {activeView === 'life' && (
            <MarriedLifeTravelView onNavigate={setActiveView} />
          )}
          {(activeView === 'spaces' || activeView === 'wishlist') && (
            <SpacesView onNavigate={setActiveView} />
          )}
          {activeView === 'blueprint' && <BlueprintView />}
          {activeView === 'reset' && (
            <WeeklyResetView onFinish={() => setActiveView('dashboard')} />
          )}
          {activeView === 'integrations' && (
            <IntegrationsView onOpenCloudSync={() => setCloudSyncOpen(true)} />
          )}
          {activeView === 'settings' && (
            <SettingsView
              key={settingsSection ?? 'default'}
              initialSection={settingsSection}
              onOpenOnboarding={() => setOnboardingOpen(true)}
              onOpenCloudSync={() => setCloudSyncOpen(true)}
            />
          )}
            </motion.div>
          </AnimatePresence>
          </div>
        </main>

        {/* Native iOS-style Mobile Bottom Tab Bar */}
        <nav
          aria-label="Mobile navigation"
          className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-slate-200/80 bg-white/90 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
        >
          <div className="grid grid-cols-5 h-14 items-center text-[10px] font-medium">
            {(
              [
                ['dashboard', 'Home', '🏠'],
                ['calendar', 'Calendar', '📅'],
                ['notes', 'Notes', '📝'],
                ['finance', 'Finances', '💳'],
              ] as const
            ).map(([id, label, icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => handleSelectView(id)}
                className={`flex flex-col items-center justify-center gap-0.5 ${
                  activeView === id ? 'text-indigo-600 font-semibold' : 'text-slate-500'
                }`}
              >
                <span className="text-base leading-none">{icon}</span>
                <span>{label}</span>
              </button>
            ))}
            <button
              type="button"
              onClick={() => setAiOpen(true)}
              className="flex flex-col items-center justify-center gap-0.5 text-indigo-600 font-semibold"
            >
              <span className="text-base leading-none">🪄</span>
              <span>Ask AI</span>
            </button>
          </div>
        </nav>
      </div>

      <CommandPalette
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onNavigate={setActiveView}
      />

      <AiCopilotModal
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        onNavigate={setActiveView}
        currentView={activeView}
      />
      <OmniCaptureModal open={omniOpen} onClose={() => setOmniOpen(false)} />
      <CloudSyncModal open={cloudSyncOpen} onClose={() => setCloudSyncOpen(false)} />
      {isOnboardingVisible && (
        <OnboardingWizardModal
          open={isOnboardingVisible}
          onClose={() => setOnboardingOpen(false)}
        />
      )}
      <FocusSprintBar />
      <UndoToast />
    </div>
  );
}

function AuthGateWrapper({ children }: { children: React.ReactNode }) {
  const { isConfigured, loading, user } = useAuth();
  if (isConfigured && !loading && !user) {
    return <AuthGateView />;
  }
  return <>{children}</>;
}

export function App() {
  return (
    <AuthProvider>
      <AuthGateWrapper>
        <CadenceProvider>
          <CadenceShell />
        </CadenceProvider>
      </AuthGateWrapper>
    </AuthProvider>
  );
}

export default App;
