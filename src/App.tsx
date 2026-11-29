import { Wind } from 'lucide-react';
import { AirCareProvider, useAirCare } from './context/AirCareContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthScreen } from './components/auth/AuthScreen';
import { OnboardingFlow } from './components/onboarding/OnboardingFlow';
import { AppShell } from './components/layout/AppShell';
import { ToastContainer } from './components/ui/ToastContainer';
import { OverviewView } from './components/views/OverviewView';
import { AirQualityView } from './components/views/AirQualityView';
import { SmartDailyPlannerView } from './components/views/SmartDailyPlannerView';
import { IndoorAirGuideView } from './components/views/IndoorAirGuideView';
import { AIAssistantView } from './components/views/AIAssistantView';
import { SustainableAlternativesView } from './components/views/SustainableAlternativesView';
import { ImpactTrackerView } from './components/views/ImpactTrackerView';
import { CommunityView } from './components/views/CommunityView';
import { SettingsView } from './components/views/SettingsView';

function AirCareWorkspace() {
  const { authReady, user, profile, profileLoading, activeSection, toasts, dismissToast } =
    useAirCare();

  if (!authReady || profileLoading) {
    return (
      <div className="min-h-screen bg-[#F7F8F4] dark:bg-[#0F1714] flex flex-col items-center justify-center gap-3 p-6">
        <div className="w-11 h-11 rounded-xl bg-[#174C3A] text-[#D7E8A8] flex items-center justify-center">
          <Wind className="w-6 h-6" />
        </div>
        <p className="text-sm font-medium text-[#24312B] dark:text-[#EDF2EE]">
          Loading AirCare AI...
        </p>
      </div>
    );
  }

  let content = null;

  if (!user) {
    content = <AuthScreen />;
  } else if (!profile || !profile.onboardingCompleted) {
    content = <OnboardingFlow />;
  } else {
    let activeView = <OverviewView />;
    switch (activeSection) {
      case 'overview':
        activeView = <OverviewView />;
        break;
      case 'air-quality':
        activeView = <AirQualityView />;
        break;
      case 'planner':
        activeView = <SmartDailyPlannerView />;
        break;
      case 'indoor-guide':
        activeView = <IndoorAirGuideView />;
        break;
      case 'assistant':
        activeView = <AIAssistantView />;
        break;
      case 'alternatives':
        activeView = <SustainableAlternativesView />;
        break;
      case 'impact':
        activeView = <ImpactTrackerView />;
        break;
      case 'community':
        activeView = <CommunityView />;
        break;
      case 'settings':
        activeView = <SettingsView />;
        break;
    }

    content = <AppShell>{activeView}</AppShell>;
  }

  return (
    <>
      {content}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AirCareProvider>
        <AirCareWorkspace />
      </AirCareProvider>
    </ErrorBoundary>
  );
}
