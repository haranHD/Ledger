const express = require('express');
const Customer = require('../models/Customer');
const Vehicle = require('../models/Vehicle');
const { protect } = require('../middleware/auth');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { requireVehicle, withVehicleWrite } = require('../utils/vehicle');

const router = express.Router();
router.use(protect);

function vehicleFields(value) {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name || name.length > 100) {
    throw new AppError('Enter a vehicle name or registration number of up to 100 characters.', 400, 'INVALID_VEHICLE_NAME');
  }
  return { name, key: `vehicle:${name.toLowerCase()}` };
}

function handleDuplicateVehicle(err) {
  if (err.code === 11000) {
    throw new AppError('A vehicle with this name already exists.', 409, 'DUPLICATE_VEHICLE');
  }
  throw err;
}

router.get('/', asyncHandler(async (req, res) => {
  const vehicles = await Vehicle.find().sort({ name: 1, _id: 1 }).lean();
  res.json({ success: true, vehicles });
}));

router.post('/', asyncHandler(async (req, res) => {
  const fields = vehicleFields(req.body.name);
  await Vehicle.init();
  const vehicle = await Vehicle.create(fields).catch(handleDuplicateVehicle);
  res.status(201).json({ success: true, vehicle: { _id: vehicle._id, name: vehicle.name } });
}));

router.put('/:id', asyncHandler(async (req, res) => {
  const fields = vehicleFields(req.body.name);
  const current = await requireVehicle(req.params.id);
  const vehicle = await Vehicle.findByIdAndUpdate(current._id, fields, { new: true, runValidators: true })
    .select('name').lean().catch(handleDuplicateVehicle);
  if (!vehicle) throw new AppError('Vehicle not found.', 404, 'VEHICLE_NOT_FOUND');
  res.json({ success: true, vehicle });
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  await withVehicleWrite(req.params.id, async (vehicleId, session) => {
    if (await Customer.exists({ vehicleId }).session(session)) {
      throw new AppError('Move this vehicle’s customers to another vehicle before deleting it.', 409, 'VEHICLE_HAS_CUSTOMERS');
    }
    await Vehicle.deleteOne({ _id: vehicleId }, { session });
  });
  res.json({ success: true });
}));

module.exports = router;
