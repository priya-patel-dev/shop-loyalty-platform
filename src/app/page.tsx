import { getServerSession } from '@/lib/auth/session';
import { getStore } from '@/lib/db';
import { WelcomePortal } from '@/components/WelcomePortal';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const user = await getServerSession();
  const store = getStore();
  const shops = await store.listShops(false);

  // Never show admin session on the public welcome screen
  const visibleUser = user?.role === 'platform_admin' ? null : user;

  return <WelcomePortal user={visibleUser} shops={shops} />;
}
