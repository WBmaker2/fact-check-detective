import { errorTypesForGrade, type ErrorType, type GradeBand } from '../../../shared/contracts/case';
import { Icon, type IconName } from '../ui/Icon';

export function ErrorTypePicker({
  grade,
  value,
  onChange,
}: {
  grade: GradeBand;
  value?: ErrorType;
  onChange: (type: ErrorType) => void;
}) {
  const options = errorTypesForGrade(grade);
  return (
    <div className="error-picker" role="radiogroup" aria-label="오류 유형">
      {options.map((option) => (
        <button
          key={option.code}
          type="button"
          role="radio"
          aria-checked={value === option.code}
          className={`error-option${value === option.code ? ' is-selected' : ''}`}
          onClick={() => onChange(option.code)}
        >
          <span className="error-option__icon">
            <Icon name={option.icon as IconName} width={22} height={22} />
          </span>
          <span className="error-option__text">
            <strong>{option.label}</strong>
            <small>{option.short}</small>
          </span>
          {value === option.code ? (
            <span className="error-option__check"><Icon name="check" width={14} height={14} /></span>
          ) : null}
        </button>
      ))}
    </div>
  );
}
