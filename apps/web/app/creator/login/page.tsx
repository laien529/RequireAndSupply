import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { LoginForm } from '../../../components/login-form';
import { getDemoSessionCookieName, readDemoSession } from '../../../lib/demo-auth';

export default async function CreatorLoginPage() {
  const cookieStore = await cookies();
  const session = readDemoSession(cookieStore.get(getDemoSessionCookieName('creator'))?.value);
  if (session && session.portal === 'creator') {
    redirect('/creator');
  }

  return <LoginForm portal="creator" />;
}
