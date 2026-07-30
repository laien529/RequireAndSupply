import { DomainError } from '@creator-collab/shared';

export function assertPublicHttpsUrl(value: string): void {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw invalidUrl();
  }
  if (url.protocol !== 'https:' || url.username || url.password || isLocalHostname(url.hostname))
    throw invalidUrl();
}

export function isLocalHostname(hostname: string): boolean {
  const value = hostname.toLowerCase();
  return (
    value === 'localhost' ||
    value.endsWith('.localhost') ||
    value.endsWith('.local') ||
    value.endsWith('.internal') ||
    value === '0.0.0.0' ||
    value === '127.0.0.1' ||
    value === '::1'
  );
}

function invalidUrl(): DomainError {
  return new DomainError({
    code: 'PUBLICATION_URL_NOT_PUBLIC',
    title: '发布链接必须是公开 HTTPS URL',
    status: 400,
  });
}
