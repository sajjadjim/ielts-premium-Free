import { requireAdmin } from '@/lib/services/auth.service';
import { AdminShell } from '@/components/admin/admin-shell';
import { FirebaseTokenSync } from '@/components/providers/firebase-token-sync';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }) {
  const { user, profile } = await requireAdmin();

  return (
    <>
      <FirebaseTokenSync />
      <AdminShell user={user} profile={profile}>
        {children}
      </AdminShell>
    </>
  );
}
