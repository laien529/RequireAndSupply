import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { LoginForm } from '../../../components/login-form';
import { getDemoSessionCookieName, readDemoSession } from '../../../lib/demo-auth';

export default async function MerchantLoginPage() {
  const cookieStore = await cookies();
  const session = readDemoSession(cookieStore.get(getDemoSessionCookieName('merchant'))?.value);
  if (session && session.portal === 'merchant') {
    redirect('/merchant');
  }

  return <LoginForm portal="merchant" />;
}
