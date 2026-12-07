const mongoose = require('mongoose');
const Vehicle = require('../models/Vehicle');
const { isTransactionsSupported } = require('../config/db');
const { withCustomerLock } = require('./customerMutex');
const { AppError } = require('../middleware/errorHandler');

function vehicleObjectId(id) {
  if (typeof id !== 'string' || !mongoose.isObjectIdOrHexString(id)) {
    throw new AppError('Select a valid vehicle.', 400, 'VEHICLE_REQUIRED');
  }
  return new mongoose.Types.ObjectId(id);
}

async function requireVehicle(id) {
  const vehicle = await Vehicle.findById(vehicleObjectId(id)).lean();
  if (!vehicle) {
    throw new AppError('Vehicle not found.', 404, 'VEHICLE_NOT_FOUND');
  }
  return vehicle;
}

// Serialize assignments and deletion against the same vehicle.
async function withVehicleWrite(id, operation) {
  const objectId = vehicleObjectId(id);
  return withCustomerLock(`vehicle:${objectId}`, async () => {
    if (!isTransactionsSupported()) {
      const vehicle = await requireVehicle(id);
      return operation(vehicle._id, null);
    }

    const session = await mongoose.startSession();
    try {
      return await session.withTransaction(async () => {
        const vehicle = await Vehicle.findOneAndUpdate(
          { _id: objectId },
          { $inc: { __v: 1 } },
          { session }
        );
        if (!vehicle) throw new AppError('Vehicle not found.', 404, 'VEHICLE_NOT_FOUND');
        return operation(objectId, session);
      });
    } finally {
      await session.endSession();
    }
  });
}

module.exports = { requireVehicle, withVehicleWrite };
