import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { customerService, extractErrorMessage } from '../services/api';
import { useToast } from '../hooks/useToast';
import CustomerSelect from './CustomerSelect';
import ErrorAlert from './ErrorAlert';
import Modal from './Modal';
import VehicleSelect from './VehicleSelect';

export default function AssignCustomerModal({ vehicleId, onClose, onSuccess }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [customers, setCustomers] = useState([]);
  const [customerId, setCustomerId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    customerService.list({ sort: 'name' }).then(({ customers }) => {
      if (active) setCustomers(customers.filter((customer) => customer.vehicleId?._id !== vehicleId));
    }).catch((err) => {
      if (active) setError(extractErrorMessage(err));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [vehicleId]);

  async function assignCustomer(event) {
    event.preventDefault();
    if (!customerId || saving) return;
    setSaving(true);
    setError('');
    try {
      await customerService.update(customerId, { vehicleId });
      showToast(t('vehicles.customerAssigned'));
      onSuccess();
      onClose();
    } catch (err) {
      setError(extractErrorMessage(err));
      setSaving(false);
    }
  }

  return (
    <Modal
      isOpen
      onClose={saving ? () => {} : onClose}
      title={t('vehicles.assignExisting')}
      subtitle={t('vehicles.assignDescription')}
    >
      <form onSubmit={assignCustomer} className="space-y-4">
        <ErrorAlert message={error} />
        <VehicleSelect value={vehicleId} disabled />
        <CustomerSelect
          customers={customers}
          value={customerId}
          onChange={setCustomerId}
          loading={loading}
          disabled={saving || customers.length === 0}
          showVehicle
        />
        {!loading && !error && customers.length === 0 && (
          <p className="text-sm text-slate-600">{t('vehicles.noCustomersToAssign')}</p>
        )}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" onClick={onClose} disabled={saving} className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700">
            {t('common.cancel')}
          </button>
          <button type="submit" disabled={!customerId || saving} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
            {t(saving ? 'common.saving' : 'vehicles.assignCustomer')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
