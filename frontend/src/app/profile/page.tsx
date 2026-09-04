"use client";
import SkillsSection from '@/components/SkillsSection';
import PortfolioSection from '@/components/PortfolioSection';
import Protected from '@/components/Protected';

export default function ProfilePage() {
  return (
    <Protected>
      <div className="px-4 py-6">
        <header className="mb-6">
          <h1 className="text-2xl font-bold">Profile</h1>
          <p className="text-sm text-gray-600 mt-1">Manage your skills and portfolio to improve job matching.</p>
        </header>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div>
            <SkillsSection />
          </div>
          <div className="md:col-span-1">
            <PortfolioSection />
          </div>
        </div>
      </div>
    </Protected>
  );
}
