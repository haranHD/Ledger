/**
 * Round monetary amount to 2 decimal places safely.
 */
function roundCurrency(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

/**
 * Convert currency amount to integer paise/cents for exact comparisons.
 */
function toPaise(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100);
}

/**
 * Format INR currency string for backend error messages.
 */
function formatINR(value) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(roundCurrency(value));
}

module.exports = {
  roundCurrency,
  toPaise,
  formatINR,
};
