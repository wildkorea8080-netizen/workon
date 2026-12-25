import OrganizationManager from '@/components/admin/OrganizationManager';
import OrgApiKeysPanel from '@/components/admin/OrgApiKeysPanel';
import DormantLockPanel from '@/components/admin/DormantLockPanel';
import ConversationRetentionPanel from '@/components/admin/ConversationRetentionPanel';
import OrgSsoPanel from '@/components/admin/OrgSsoPanel';
import OrgSsoLinkPanel from '@/components/admin/OrgSsoLinkPanel';
import OrgWritingGuidePanel from '@/components/admin/OrgWritingGuidePanel';
import LibrarySharesPanel from '@/components/admin/LibrarySharesPanel';
import WebSearchPanel from '@/components/admin/WebSearchPanel';
import BudgetAlertsPanel from '@/components/admin/BudgetAlertsPanel';

export default function AdminOrganizationPage() {
  return (
    <>
      <OrganizationManager />
      <OrgWritingGuidePanel />
      <BudgetAlertsPanel />
      <DormantLockPanel />
      <ConversationRetentionPanel />
      <WebSearchPanel />
      <OrgSsoPanel />
      <OrgSsoLinkPanel />
      <LibrarySharesPanel />
      <OrgApiKeysPanel />
    </>
  );
}
