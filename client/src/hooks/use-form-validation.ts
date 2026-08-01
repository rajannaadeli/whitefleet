import { useCallback, useState } from 'react';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ValidationRule {
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  pattern?: RegExp;
  /** Custom validator — return error message string or null/undefined if valid */
  custom?: (value: string) => string | null | undefined;
  message?: string; // override message for required/minLength/maxLength/pattern
}

export type ValidationRules<T extends Record<string, unknown>> = Partial<
  Record<keyof T, ValidationRule>
>;

export type ValidationErrors<T extends Record<string, unknown>> = Partial<
  Record<keyof T, string>
>;

export interface FormValidationReturn<T extends Record<string, unknown>> {
  /** Current error map — only contains entries for fields that failed */
  errors: ValidationErrors<T>;
  /** Validate a single field on blur */
  validateField: (field: keyof T, value: string) => boolean;
  /** Validate all fields at once (on submit). Returns true if all valid */
  validateAll: (values: Partial<Record<keyof T, string>>) => boolean;
  /** Clear error for a single field (on user input) */
  clearError: (field: keyof T) => void;
  /** Clear all errors */
  clearAll: () => void;
  /** Returns true if the field has an error */
  hasError: (field: keyof T) => boolean;
  /** Returns the error message for a field (or undefined) */
  getError: (field: keyof T) => string | undefined;
  /**
   * Helper to get props to spread onto an Input/Textarea.
   * Provides: onBlur, aria-invalid, aria-describedby
   */
  getFieldProps: (field: keyof T, value: string) => {
    onBlur: () => void;
    'aria-invalid': boolean;
    'aria-describedby': string;
  };
}

// ─── Validator ────────────────────────────────────────────────────────────────

function validateValue(value: string, rule: ValidationRule): string | null {
  const trimmed = value?.trim() ?? '';

  if (rule.required && !trimmed) {
    return rule.message ?? 'This field is required.';
  }

  // Skip length/pattern checks if empty and not required
  if (!trimmed) return null;

  if (rule.minLength && trimmed.length < rule.minLength) {
    return rule.message ?? `Must be at least ${rule.minLength} characters.`;
  }

  if (rule.maxLength && trimmed.length > rule.maxLength) {
    return rule.message ?? `Must be no more than ${rule.maxLength} characters.`;
  }

  if (rule.pattern && !rule.pattern.test(trimmed)) {
    return rule.message ?? 'Invalid format.';
  }

  if (rule.custom) {
    const customError = rule.custom(trimmed);
    if (customError) return customError;
  }

  return null;
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

/**
 * useFormValidation — lightweight inline form validation.
 *
 * Usage:
 *   const { errors, validateField, validateAll, getFieldProps } = useFormValidation({
 *     name: { required: true },
 *     email: { required: true, pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: 'Enter a valid email' },
 *   });
 *
 *   // In JSX:
 *   <Input {...getFieldProps('name', form.name)} />
 *   {errors.name && <p className="text-xs text-destructive mt-1">{errors.name}</p>}
 */
export function useFormValidation<T extends Record<string, unknown>>(
  rules: ValidationRules<T>,
): FormValidationReturn<T> {
  const [errors, setErrors] = useState<ValidationErrors<T>>({});

  const validateField = useCallback(
    (field: keyof T, value: string): boolean => {
      const rule = rules[field];
      if (!rule) return true;
      const error = validateValue(value, rule);
      setErrors((prev) => {
        if (error) return { ...prev, [field]: error };
        const next = { ...prev };
        delete next[field];
        return next;
      });
      return !error;
    },
    [rules],
  );

  const validateAll = useCallback(
    (values: Partial<Record<keyof T, string>>): boolean => {
      const newErrors: ValidationErrors<T> = {};
      let allValid = true;
      for (const field of Object.keys(rules) as Array<keyof T>) {
        const rule = rules[field];
        if (!rule) continue;
        const value = (values[field] as string) ?? '';
        const error = validateValue(value, rule);
        if (error) {
          newErrors[field] = error;
          allValid = false;
        }
      }
      setErrors(newErrors);
      return allValid;
    },
    [rules],
  );

  const clearError = useCallback((field: keyof T) => {
    setErrors((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }, []);

  const clearAll = useCallback(() => setErrors({}), []);

  const hasError = useCallback(
    (field: keyof T) => !!errors[field],
    [errors],
  );

  const getError = useCallback(
    (field: keyof T) => errors[field],
    [errors],
  );

  const getFieldProps = useCallback(
    (field: keyof T, value: string) => ({
      onBlur: () => validateField(field, value),
      'aria-invalid': !!errors[field],
      'aria-describedby': `${String(field)}-error`,
    }),
    [errors, validateField],
  );

  return { errors, validateField, validateAll, clearError, clearAll, hasError, getError, getFieldProps };
}
