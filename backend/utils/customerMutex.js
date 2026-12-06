const locks = new Map();

/**
 * Serialize async operations per customer key in-process so concurrent
 * transactions for the same customer never interleave reads and writes.
 */
async function withCustomerLock(customerId, task) {
  const key = String(customerId);
  const previous = locks.get(key) || Promise.resolve();

  let release;
  const current = new Promise((resolve) => {
    release = resolve;
  });

  const chained = previous.then(() => current);
  locks.set(key, chained);

  try {
    await previous;
    return await task();
  } finally {
    release();
    if (locks.get(key) === chained) {
      locks.delete(key);
    }
  }
}

module.exports = {
  withCustomerLock,
};
