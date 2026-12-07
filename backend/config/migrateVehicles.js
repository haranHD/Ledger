const Customer = require('../models/Customer');
const Vehicle = require('../models/Vehicle');

let migration;

function migrateVehicles() {
  if (!migration) {
    migration = (async () => {
      const filter = { vehicleId: null };
      if (!(await Customer.exists(filter))) return;

      await Vehicle.init();
      const vehicle = await Vehicle.findOneAndUpdate(
        { key: 'legacy-customers' },
        { $setOnInsert: { name: 'Existing Customers' } },
        { upsert: true, new: true }
      ).catch((err) => {
        if (err.code !== 11000) throw err;
        return Vehicle.findOne({ key: 'legacy-customers' });
      });
      await Customer.updateMany(filter, { $set: { vehicleId: vehicle._id } }, { timestamps: false });
    })().catch((err) => {
      migration = null;
      throw err;
    });
  }
  return migration;
}

module.exports = migrateVehicles;
