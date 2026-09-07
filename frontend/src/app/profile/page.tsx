"use client";
import SkillsSection from '@/components/SkillsSection';
import PortfolioSection from '@/components/PortfolioSection';
import PreferencesSection from '@/components/PreferencesSection';
import Protected from '@/components/Protected';

export default function ProfilePage() {
  return (
    <Protected>
      <div className="px-4 py-8">
        <header className="mb-8">
          <h1 className="text-3xl font-semibold text-ink font-display">Profile</h1>
          <p className="text-sm text-muted mt-2">
            Manage your skills, portfolio, and preferences to improve job matching.
          </p>
        </header>

        <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
          <div>
            <SkillsSection />
          </div>
          <div className="md:col-span-1">
            <PortfolioSection />
          </div>
        </div>

        <div className="mt-8">
          <PreferencesSection />
        </div>
      </div>
    </Protected>
  );
}
