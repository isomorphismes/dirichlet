export const MAX_PRIME = 31;

export function isPrime(n) {
  if (!Number.isInteger(n) || n<2) return false;
  for (let d=2;d*d<=n;d++) if (n%d===0) return false;
  return true;
}

// Reject non-numbers before comparison and cap the trial division work.
export function isLocalPrime(n) {
  return Number.isInteger(n) && n<=MAX_PRIME && isPrime(n);
}
