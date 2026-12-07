import { useEffect, useMemo, useState } from 'react';
import { Truck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { extractErrorMessage, vehicleService } from '../services/api';
import ErrorAlert from './ErrorAlert';
import SelectDropdown from './common/SelectDropdown';

export default function VehicleSelect({ value, onChange, allowAll = false, disabled = false }) {
  const { t } = useTranslation();
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);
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

  const allVehiclesLabel = t('vehicles.all');
  const options = useMemo(() => {
    const vehicleOptions = vehicles.map((vehicle) => ({ value: vehicle._id, label: vehicle.name }));
    return allowAll ? [{ value: '', label: allVehiclesLabel }, ...vehicleOptions] : vehicleOptions;
  }, [vehicles, allowAll, allVehiclesLabel]);

  return (
    <div className="space-y-1">
      <span className="block text-sm font-medium text-slate-700">{t('vehicles.vehicle')}</span>
      <SelectDropdown
        options={options}
        value={value}
        onChange={onChange}
        ariaLabel={t('vehicles.vehicle')}
        placeholder={t(loading ? 'vehicles.loading' : 'vehicles.choose')}
        icon={Truck}
        disabled={disabled || loading || Boolean(error) || options.length === 0}
        fullWidth
      />
      <ErrorAlert message={error} />
    </div>
  );
}
