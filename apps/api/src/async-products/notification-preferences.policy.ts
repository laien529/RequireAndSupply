export function isValidPushEndpoint(value: string | null): boolean {
  if (!value) return false;
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

export function canEnablePush(value: string | null): boolean {
  return isValidPushEndpoint(value);
}
