import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { PortalDashboard } from '../../components/portal-dashboard';
import { getDemoSessionCookieName, readDemoSession } from '../../lib/demo-auth';

export default async function McnDashboardPage() {
  const session = readDemoSession((await cookies()).get(getDemoSessionCookieName('mcn'))?.value);
  if (!session || session.portal !== 'mcn') {
    redirect('/mcn/login');
  }

  return <PortalDashboard account={session} portal="mcn" />;
}
