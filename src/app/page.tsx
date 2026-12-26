import { getStore } from '@/lib/db';
import { WelcomePortal } from '@/components/WelcomePortal';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const store = getStore();
  const shops = await store.listShops(false);

  return <WelcomePortal shops={shops} />;
}
