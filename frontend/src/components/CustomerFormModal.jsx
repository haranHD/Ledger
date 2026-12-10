import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import VehicleSelect from './VehicleSelect';
import Modal from './Modal';
import ErrorAlert from './ErrorAlert';
import { customerService, extractErrorMessage, extractSuccessMessage } from '../services/api';
import { useToast } from '../hooks/useToast';

export default function CustomerFormModal({ isOpen, onClose, customer = null, vehicleId = '', onSuccess }) {
  const isEditing = Boolean(customer);
  const currentVehicleId = customer?.vehicleId?._id || '';
  const { t } = useTranslation();
  const { showToast } = useToast();

  const [form, setForm] = useState({
    name: '',
    phone: '',
    address: '',
  });
  const [selectedVehicleId, setSelectedVehicleId] = useState(vehicleId);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setError('');
      setSelectedVehicleId(isEditing ? currentVehicleId : vehicleId);
      setForm({
        name: customer?.name || '',
        phone: customer?.phone || '',
        address: customer?.address || '',
      });
    }
  }, [isOpen, customer, vehicleId, isEditing, currentVehicleId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!form.name.trim() || form.name.trim().length < 2) {
      setError(t('validation.customerNameMin'));
      return;
    }
    if (!form.phone.trim()) {
      setError(t('validation.phoneRequired'));
      return;
    }

    if (!/^[0-9]{10}$/.test(form.phone.trim())) {
      setError(t('errors.INVALID_PHONE_NUMBER'));
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: form.name.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        ...((!isEditing || selectedVehicleId !== currentVehicleId) && { vehicleId: selectedVehicleId }),
      };

      const res = isEditing
        ? await customerService.update(customer._id, payload)
        : await customerService.create(payload);

      showToast(
        extractSuccessMessage(
          res,
          isEditing ? 'notifications.CUSTOMER_UPDATED' : 'notifications.CUSTOMER_CREATED'
        )
      );
      onSuccess?.(res.customer);
      onClose();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? t('customers.editCustomer') : t('customers.registerCustomer')}
      subtitle={
        isEditing
          ? t('customers.editSubtitle', { customerId: customer.customerId })
          : t('customers.addSubtitle')
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <ErrorAlert message={error} />
        <div>
          <VehicleSelect value={selectedVehicleId} onChange={setSelectedVehicleId} disabled={submitting} />
          {isEditing && selectedVehicleId && selectedVehicleId !== currentVehicleId && (
            <p className="mt-1 text-xs text-slate-600">{t('vehicles.assignDescription')}</p>
          )}
          {!isEditing && (
            <Link to="/vehicles" className="mt-1 inline-block text-xs font-medium text-blue-700">
              {t('vehicles.add')}
            </Link>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            {t('customers.customerName')} <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            placeholder={t('customers.customerNamePlaceholder')}
            className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            {t('customers.phoneNumber')} <span className="text-red-500">*</span>
          </label>
          <input
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            aria-describedby="customer-mobile-help"
            value={form.phone}
            onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
            placeholder={t('customers.phonePlaceholder')}
            className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 tabular-nums"
            required
          />
          <p id="customer-mobile-help" className="mt-1 text-xs text-slate-500">
            {t('customers.mobileHelp')}
          </p>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            {t('customers.address')}
          </label>
          <textarea
            rows={3}
            value={form.address}
            onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
            placeholder={t('customers.addressPlaceholder')}
            className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 resize-none"
          />
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            {t('common.cancel')}
          </button>
          <button
            type="submit"
            disabled={submitting || !selectedVehicleId}
            className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            {submitting
              ? isEditing
                ? t('common.saving')
                : t('customers.registering')
              : isEditing
              ? t('customers.saveChanges')
              : t('customers.registerButton')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
