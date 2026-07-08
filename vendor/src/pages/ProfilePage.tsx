import { useState } from "react";
import { PageHeader, Tabs } from "../components/ui";
import ProfileTab from "../components/profile/ProfileTab";
import BranchesTab from "../components/profile/BranchesTab";
import StaffTab from "../components/profile/StaffTab";
import AvailabilityTab from "../components/profile/AvailabilityTab";
import NotificationsTab from "../components/profile/NotificationsTab";

// 60 — Vendor profile & settings hub. Combines profile management, branch and
// staff management, availability calendar management and notification
// preferences into a single tabbed screen.

const TABS = [
  { key: "profile", label: "Profile" },
  { key: "branches", label: "Branches" },
  { key: "staff", label: "Staff" },
  { key: "availability", label: "Availability" },
  { key: "notifications", label: "Notifications" },
];

export default function ProfilePage() {
  const [tab, setTab] = useState("profile");

  return (
    <div>
      <PageHeader
        title="Profile & Settings"
        subtitle="Manage your business, team and preferences"
      />

      <Tabs tabs={TABS} active={tab} onChange={setTab} />

      <div className="card">
        {tab === "profile" && <ProfileTab />}
        {tab === "branches" && <BranchesTab />}
        {tab === "staff" && <StaffTab />}
        {tab === "availability" && <AvailabilityTab />}
        {tab === "notifications" && <NotificationsTab />}
      </div>
    </div>
  );
}
