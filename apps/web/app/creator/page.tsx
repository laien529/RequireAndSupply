import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { PortalDashboard } from '../../components/portal-dashboard';
import { getDemoSessionCookieName, readDemoSession } from '../../lib/demo-auth';

export default async function CreatorDashboardPage() {
  const session = readDemoSession((await cookies()).get(getDemoSessionCookieName('creator'))?.value);
  if (!session || session.portal !== 'creator') {
    redirect('/creator/login');
  }

  return <PortalDashboard account={session} portal="creator" />;
}
