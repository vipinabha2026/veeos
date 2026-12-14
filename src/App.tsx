import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { AiCopilotModal } from './components/AiCopilotModal';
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
import type { ViewId } from './types/cadence';

const SIDEBAR_PREF_KEY = 'cadence_sidebar_pref_v1';

function CadenceShell() {
  const { state, activeSprintTaskId } = useCadence();
  const [activeView, setActiveView] = useState<ViewId>('dashboard');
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

  const handleSelectView = (view: ViewId) => {
    setSettingsSection(undefined);
    setActiveView(view);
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
          className={`mx-auto max-w-[1440px] px-4 py-4 sm:px-6 lg:px-6 ${
            activeSprintTaskId ? 'pb-28' : ''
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
          {activeView === 'startups' && <StartupsView />}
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

export function App() {
  return (
    <AuthProvider>
      <CadenceProvider>
        <CadenceShell />
      </CadenceProvider>
    </AuthProvider>
  );
}

export default App;
