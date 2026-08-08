import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { PortalDashboard } from '../../components/portal-dashboard';
import { getDemoSessionCookieName, readDemoSession } from '../../lib/demo-auth';

export default async function MerchantDashboardPage() {
  const session = readDemoSession((await cookies()).get(getDemoSessionCookieName('merchant'))?.value);
  if (!session || session.portal !== 'merchant') {
    redirect('/merchant/login');
  }

  return <PortalDashboard account={session} portal="merchant" />;
}
