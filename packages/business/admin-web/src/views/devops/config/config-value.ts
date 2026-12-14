import { z } from '@vben/common-ui';
import { $t } from '@vben/locales';

export type ConfigValueType =
  | 'ARRAY'
  | 'BOOLEAN'
  | 'JSON'
  | 'NUMBER'
  | 'STRING';

export function getConfigTypeOptions(): Array<{
  label: string;
  value: ConfigValueType;
}> {
  return [
    { value: 'STRING', label: $t('devops.config.typeString') },
    { value: 'NUMBER', label: $t('devops.config.typeNumber') },
    { value: 'BOOLEAN', label: $t('devops.config.typeBoolean') },
    { value: 'JSON', label: $t('devops.config.typeJson') },
    { value: 'ARRAY', label: $t('devops.config.typeArray') },
  ];
}

export function getConfigTypeLabel(type?: string): string {
  const matched = getConfigTypeOptions().find((item) => item.value === type);
  return matched?.label ?? type ?? '-';
}

export function normalizeConfigValueType(type?: string): ConfigValueType {
  if (
    type === 'ARRAY' ||
    type === 'BOOLEAN' ||
    type === 'JSON' ||
    type === 'NUMBER' ||
    type === 'STRING'
  ) {
    return type;
  }
  return 'STRING';
}

export function isStructuredConfigValueType(type?: string) {
  const normalizedType = normalizeConfigValueType(type);
  return normalizedType === 'JSON' || normalizedType === 'ARRAY';
}

export function getConfigValuePlaceholder(type?: string) {
  switch (normalizeConfigValueType(type)) {
    case 'ARRAY': {
      return $t('devops.config.valuePlaceholderArray');
    }
    case 'BOOLEAN': {
      return $t('devops.config.valuePlaceholderBoolean');
    }
    case 'JSON': {
      return $t('devops.config.valuePlaceholderJson');
    }
    case 'NUMBER': {
      return $t('devops.config.valuePlaceholderNumber');
    }
    default: {
      return $t('devops.config.valuePlaceholderString');
    }
  }
}

interface ConfigValueValidationOptions {
  required?: boolean;
}

function isEmptyConfigValue(
  value: null | string | undefined,
): value is '' | null | undefined {
  return value === undefined || value === null || value === '';
}

function getConfigValueStringRule(required: boolean, message: string) {
  if (required) {
    return z.string().min(1, message);
  }

  return z.preprocess((value) => {
    if (value === null || value === undefined) {
      return '';
    }
    if (
      typeof value === 'string' ||
      typeof value === 'number' ||
      typeof value === 'boolean'
    ) {
      return String(value);
    }
    return JSON.stringify(value);
  }, z.string());
}

export function getConfigValueRules(
  type?: string,
  options: ConfigValueValidationOptions = {},
) {
  const required = options.required ?? true;

  switch (normalizeConfigValueType(type)) {
    case 'ARRAY': {
      const rule = getConfigValueStringRule(
        required,
        $t('devops.config.enterArray'),
      );
      return rule.refine(
        (value) =>
          (!required && isEmptyConfigValue(value)) || isValidArray(value),
        {
          message: $t('devops.config.invalidArray'),
        },
      );
    }
    case 'BOOLEAN': {
      const rule = getConfigValueStringRule(
        required,
        $t('devops.config.enterBoolean'),
      );
      return rule.refine(
        (value) =>
          (!required && isEmptyConfigValue(value)) ||
          /^(?:true|false|0|1)$/i.test(value),
        $t('devops.config.valuePlaceholderBoolean'),
      );
    }
    case 'JSON': {
      const rule = getConfigValueStringRule(
        required,
        $t('devops.config.enterJson'),
      );
      return rule.refine(
        (value) =>
          (!required && isEmptyConfigValue(value)) || isValidJson(value),
        {
          message: $t('devops.config.invalidJson'),
        },
      );
    }
    case 'NUMBER': {
      const rule = getConfigValueStringRule(
        required,
        $t('devops.config.enterNumber'),
      );
      return rule.refine(
        (value) =>
          (!required && isEmptyConfigValue(value)) ||
          /^-?\d+(?:\.\d+)?$/.test(value),
        $t('devops.config.invalidNumber'),
      );
    }
    default: {
      return getConfigValueStringRule(
        required,
        $t('devops.config.valuePlaceholderString'),
      );
    }
  }
}

export function getConfigValueComponent(type?: string) {
  return isStructuredConfigValueType(type) ? 'Textarea' : 'Input';
}

export function getConfigValueComponentProps(type?: string) {
  const placeholder = getConfigValuePlaceholder(type);
  if (!isStructuredConfigValueType(type)) {
    return { placeholder };
  }

  return {
    autoSize: { minRows: 8, maxRows: 12 },
    placeholder,
    style: {
      fontFamily:
        "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', monospace",
      lineHeight: '1.6',
    },
  };
}

export function validateConfigValue(
  value: null | string | undefined,
  type?: string,
  options: ConfigValueValidationOptions = {},
) {
  const required = options.required ?? true;

  if (isEmptyConfigValue(value)) {
    return !required;
  }

  const configValue = value;
  switch (normalizeConfigValueType(type)) {
    case 'ARRAY': {
      return isValidArray(configValue);
    }
    case 'BOOLEAN': {
      return /^(?:true|false|0|1)$/i.test(configValue);
    }
    case 'JSON': {
      return isValidJson(configValue);
    }
    case 'NUMBER': {
      return /^-?\d+(?:\.\d+)?$/.test(configValue);
    }
    default: {
      return true;
    }
  }
}

export function getConfigValueInvalidMessage(type?: string) {
  switch (normalizeConfigValueType(type)) {
    case 'ARRAY': {
      return $t('devops.config.invalidValueArray');
    }
    case 'BOOLEAN': {
      return $t('devops.config.invalidValueBoolean');
    }
    case 'JSON': {
      return $t('devops.config.invalidValueJson');
    }
    case 'NUMBER': {
      return $t('devops.config.invalidValueNumber');
    }
    default: {
      return $t('devops.config.valuePlaceholderString');
    }
  }
}

export function formatStructuredConfigValue(
  value: string,
  type?: string,
  compact = false,
): { message: string; success: false } | { success: true; value: string } {
  const normalizedType = normalizeConfigValueType(type);
  if (!isStructuredConfigValueType(normalizedType)) {
    return {
      success: false,
      message: $t('devops.config.formatUnsupported'),
    };
  }

  try {
    const parsed = JSON.parse(value);
    if (normalizedType === 'ARRAY' && !Array.isArray(parsed)) {
      return { success: false, message: $t('devops.config.invalidArray') };
    }
    return {
      success: true,
      value: JSON.stringify(parsed, null, compact ? 0 : 2),
    };
  } catch {
    return {
      success: false,
      message:
        normalizedType === 'ARRAY'
          ? $t('devops.config.invalidArray')
          : $t('devops.config.invalidJson'),
    };
  }
}

function isValidJson(value: string) {
  try {
    JSON.parse(value);
    return true;
  } catch {
    return false;
  }
}

function isValidArray(value: string) {
  try {
    return Array.isArray(JSON.parse(value));
  } catch {
    return false;
  }
}
