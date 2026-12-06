import { useTranslation } from 'react-i18next';
import Modal from './Modal';
import TransactionForm from './TransactionForm';

export default function TransactionModal({
  isOpen,
  onClose,
  mode = 'LENDING',
  initialCustomerId = '',
  lockCustomer = false,
  onSuccess,
}) {
  const { t } = useTranslation();
  const isRepayment = mode === 'REPAYMENT';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isRepayment ? t('repayments.modalTitle') : t('lending.modalTitle')}
      subtitle={isRepayment ? t('repayments.modalSubtitle') : t('lending.modalSubtitle')}
    >
      <TransactionForm
        mode={mode}
        initialCustomerId={initialCustomerId}
        lockCustomer={lockCustomer}
        onCancel={onClose}
        onSuccess={(res) => {
          onSuccess?.(res);
          onClose();
        }}
      />
    </Modal>
  );
}
