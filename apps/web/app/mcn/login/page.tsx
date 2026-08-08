import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { LoginForm } from '../../../components/login-form';
import { getDemoSessionCookieName, readDemoSession } from '../../../lib/demo-auth';

export default async function McnLoginPage() {
  const cookieStore = await cookies();
  const session = readDemoSession(cookieStore.get(getDemoSessionCookieName('mcn'))?.value);
  if (session && session.portal === 'mcn') {
    redirect('/mcn');
  }

  return <LoginForm portal="mcn" />;
}
