export interface Money {
  amountMinor: bigint;
  currency: string;
}

const currencyPattern = /^[A-Z]{3}$/;

export function money(amountMinor: bigint, currency: string): Money {
  if (!currencyPattern.test(currency)) {
    throw new Error('Currency must be a three-letter ISO 4217 code.');
  }

  return { amountMinor, currency };
}

export function addMoney(left: Money, right: Money): Money {
  if (left.currency !== right.currency) {
    throw new Error('Cannot add money in different currencies.');
  }

  return money(left.amountMinor + right.amountMinor, left.currency);
}
