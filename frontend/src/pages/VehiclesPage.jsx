import { useEffect, useRef, useState } from 'react';
import { Edit3, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { extractErrorMessage, vehicleService } from '../services/api';
import ConfirmDialog from '../components/ConfirmDialog';
import { useToast } from '../hooks/useToast';
import ErrorAlert from '../components/ErrorAlert';
import LoadingState from '../components/LoadingState';

export default function VehiclesPage() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const nameInput = useRef(null);
  const [vehicles, setVehicles] = useState([]);
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    vehicleService.list().then(({ vehicles }) => {
      if (active) setVehicles(vehicles);
    }).catch((err) => {
      if (active) setError(extractErrorMessage(err));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  async function saveVehicle(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const { vehicle } = editingId
        ? await vehicleService.update(editingId, name.trim())
        : await vehicleService.create(name.trim());
      setVehicles((current) => [...current.filter(({ _id }) => _id !== vehicle._id), vehicle]
        .sort((a, b) => a.name.localeCompare(b.name)));
      if (editingId) showToast(t('vehicles.updated'));
      setEditingId(null);
      setName('');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function deleteVehicle() {
    setDeleting(true);
    try {
      await vehicleService.remove(deleteTarget._id);
      setVehicles((current) => current.filter((vehicle) => vehicle._id !== deleteTarget._id));
      if (editingId === deleteTarget._id) {
        setEditingId(null);
        setName('');
      }
      showToast(t('vehicles.deleted'));
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  }

  return (
    <div className="space-y-5">
      <form onSubmit={saveVehicle} className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <label className="min-w-48 flex-1 text-sm font-medium text-slate-700">
          {t('vehicles.name')}
          <input
            ref={nameInput}
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            maxLength={100}
            className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2"
          />
        </label>
        <button
          type="submit"
          disabled={saving || loading || !name.trim()}
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {t(saving ? 'common.saving' : editingId ? 'vehicles.saveChanges' : 'vehicles.add')}
        </button>
        {editingId && (
          <button
            type="button"
            disabled={saving}
            onClick={() => { setEditingId(null); setName(''); setError(''); }}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            {t('common.cancel')}
          </button>
        )}
      </form>
      <ErrorAlert message={error} />
      {loading && <LoadingState label={t('vehicles.loading')} />}
      {!loading && !error && vehicles.length === 0 && <p className="text-sm text-slate-600">{t('vehicles.empty')}</p>}
      <ul className="grid gap-4 md:grid-cols-2">
        {vehicles.map((vehicle) => {
          const scope = `?vehicleId=${vehicle._id}`;
          return (
            <li key={vehicle._id} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-start justify-between gap-2">
                <h2 className="min-w-0 break-words font-semibold text-slate-900">{vehicle.name}</h2>
                <div className="flex shrink-0 gap-1">
                  <button
                    type="button"
                    title={t('common.edit')}
                    aria-label={t('vehicles.editVehicle', { name: vehicle.name })}
                    disabled={saving || deleting}
                    onClick={() => {
                      setEditingId(vehicle._id);
                      setName(vehicle.name);
                      setError('');
                      nameInput.current?.focus();
                    }}
                    className="rounded-md p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-700"
                  >
                    <Edit3 aria-hidden="true" className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    title={t('common.delete')}
                    aria-label={t('vehicles.deleteVehicle', { name: vehicle.name })}
                    disabled={saving || deleting}
                    onClick={() => setDeleteTarget(vehicle)}
                    className="rounded-md p-2 text-slate-500 hover:bg-red-50 hover:text-red-700"
                  >
                    <Trash2 aria-hidden="true" className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm font-medium text-blue-700">
                <Link to={`/customers${scope}`}>{t('customers.title')}</Link>
                <Link to={`/lending${scope}`}>{t('lending.navLabel')}</Link>
                <Link to={`/repayment${scope}`}>{t('repayments.navLabel')}</Link>
                <Link to={`/transactions${scope}`}>{t('transactions.title')}</Link>
                <Link to={`/reports${scope}`}>{t('reports.title')}</Link>
              </div>
            </li>
          );
        })}
      </ul>
      {deleteTarget && (
        <ConfirmDialog
          isOpen
          title={t('vehicles.deleteTitle')}
          message={t('vehicles.deleteMessage', { name: deleteTarget.name })}
          loading={deleting}
          onClose={() => { if (!deleting) setDeleteTarget(null); }}
          onConfirm={deleteVehicle}
        />
      )}
    </div>
  );
}
