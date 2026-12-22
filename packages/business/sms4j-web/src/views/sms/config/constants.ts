import { $t } from '@vben/locales';

export interface SmsSupplierPreset {
  accent: string;
  accentSoft: string;
  description: string;
  emptyTip: string;
  fieldHints: string[];
  label: string;
  recommended: boolean;
  supplierType: string;
  testParamsSample: string;
}

interface SmsSupplierPresetMeta {
  accent: string;
  accentSoft: string;
  descriptionKey: string;
  fieldHintKeys: string[];
  labelKey: string;
  supplierType: string;
  testParamsSample: string;
}

const RECOMMENDED_SUPPLIER_METAS: SmsSupplierPresetMeta[] = [
  {
    accent: '#1677ff',
    accentSoft: 'rgb(22 119 255 / 14%)',
    descriptionKey: 'sms.config.suppliers.alibaba.description',
    fieldHintKeys: [
      'sms.config.fieldHints.accessKeyId',
      'sms.config.fieldHints.accessKeySecret',
      'sms.config.fieldHints.signature',
      'sms.config.fieldHints.templateId',
    ],
    labelKey: 'sms.config.suppliers.alibaba.label',
    supplierType: 'alibaba',
    testParamsSample: '{"code":"1234"}',
  },
  {
    accent: '#13c2c2',
    accentSoft: 'rgb(19 194 194 / 14%)',
    descriptionKey: 'sms.config.suppliers.tencent.description',
    fieldHintKeys: [
      'sms.config.fieldHints.appIdOrSecret',
      'sms.config.fieldHints.signature',
      'sms.config.fieldHints.templateId',
      'sms.config.fieldHints.sdkAppId',
    ],
    labelKey: 'sms.config.suppliers.tencent.label',
    supplierType: 'tencent',
    testParamsSample: '{"code":"1234"}',
  },
  {
    accent: '#722ed1',
    accentSoft: 'rgb(114 46 209 / 14%)',
    descriptionKey: 'sms.config.suppliers.huawei.description',
    fieldHintKeys: [
      'sms.config.fieldHints.accessKey',
      'sms.config.fieldHints.secret',
      'sms.config.fieldHints.signature',
      'sms.config.fieldHints.templateId',
    ],
    labelKey: 'sms.config.suppliers.huawei.label',
    supplierType: 'huawei',
    testParamsSample: '{"code":"1234"}',
  },
  {
    accent: '#2f54eb',
    accentSoft: 'rgb(47 84 235 / 14%)',
    descriptionKey: 'sms.config.suppliers.cloopen.description',
    fieldHintKeys: [
      'sms.config.fieldHints.accountSid',
      'sms.config.fieldHints.authToken',
      'sms.config.fieldHints.signature',
      'sms.config.fieldHints.templateId',
    ],
    labelKey: 'sms.config.suppliers.cloopen.label',
    supplierType: 'cloopen',
    testParamsSample: '{"1":"1234","2":"5"}',
  },
  {
    accent: '#e11d48',
    accentSoft: 'rgb(225 29 72 / 14%)',
    descriptionKey: 'sms.config.suppliers.ctyun.description',
    fieldHintKeys: [
      'sms.config.fieldHints.accessKeyId',
      'sms.config.fieldHints.accessKeySecret',
      'sms.config.fieldHints.signature',
      'sms.config.fieldHints.templateId',
    ],
    labelKey: 'sms.config.suppliers.ctyun.label',
    supplierType: 'ctyun',
    testParamsSample: '{"code":"1234"}',
  },
  {
    accent: '#52c41a',
    accentSoft: 'rgb(82 196 26 / 14%)',
    descriptionKey: 'sms.config.suppliers.yunpian.description',
    fieldHintKeys: [
      'sms.config.fieldHints.accessKey',
      'sms.config.fieldHints.signature',
      'sms.config.fieldHints.templateId',
      'sms.config.fieldHints.extParams',
    ],
    labelKey: 'sms.config.suppliers.yunpian.label',
    supplierType: 'yunpian',
    testParamsSample: '{"code":"1234"}',
  },
  {
    accent: '#eb2f96',
    accentSoft: 'rgb(235 47 150 / 14%)',
    descriptionKey: 'sms.config.suppliers.montnets.description',
    fieldHintKeys: [
      'sms.config.fieldHints.enterpriseAccount',
      'sms.config.fieldHints.secretKey',
      'sms.config.fieldHints.signature',
      'sms.config.fieldHints.extParams',
    ],
    labelKey: 'sms.config.suppliers.montnets.label',
    supplierType: 'montnets',
    testParamsSample: '{"code":"1234"}',
  },
  {
    accent: '#fa8c16',
    accentSoft: 'rgb(250 140 22 / 14%)',
    descriptionKey: 'sms.config.suppliers.emay.description',
    fieldHintKeys: [
      'sms.config.fieldHints.accessKey',
      'sms.config.fieldHints.secretKey',
      'sms.config.fieldHints.signature',
      'sms.config.fieldHints.extParams',
    ],
    labelKey: 'sms.config.suppliers.emay.label',
    supplierType: 'emay',
    testParamsSample: '{"code":"1234"}',
  },
];

export const RECOMMENDED_SUPPLIER_TYPES = RECOMMENDED_SUPPLIER_METAS.map(
  (item) => item.supplierType,
);

export function getSupplierDisplayLabel(supplierType?: string): string {
  if (!supplierType) return '-';
  const normalized = supplierType.trim().toLowerCase();
  const key = `sms.config.suppliers.${normalized}.label`;
  const translated = $t(key);
  return translated === key ? normalized : translated;
}

export function getSmsSupplierPresets(): SmsSupplierPreset[] {
  return RECOMMENDED_SUPPLIER_METAS.map((meta) => {
    const label = $t(meta.labelKey);
    return {
      accent: meta.accent,
      accentSoft: meta.accentSoft,
      description: $t(meta.descriptionKey),
      emptyTip: $t('sms.config.supplierEmptyTip', { supplier: label }),
      fieldHints: meta.fieldHintKeys.map((key) => $t(key)),
      label,
      recommended: true,
      supplierType: meta.supplierType,
      testParamsSample: meta.testParamsSample,
    };
  });
}

export function buildFallbackSupplierPreset(
  supplierType: string,
  customLabel?: string,
): SmsSupplierPreset {
  const normalized = supplierType.trim().toLowerCase();
  const label = customLabel || getSupplierDisplayLabel(normalized);
  return {
    accent: '#64748b',
    accentSoft: 'rgb(100 116 139 / 14%)',
    description: $t('sms.config.fallbackSupplierDesc', { supplier: label }),
    emptyTip: $t('sms.config.supplierEmptyTip', { supplier: label }),
    fieldHints: [
      $t('sms.config.fieldHints.accessKeyId'),
      $t('sms.config.fieldHints.accessKeySecret'),
      $t('sms.config.fieldHints.signature'),
      $t('sms.config.fieldHints.templateId'),
    ],
    label,
    recommended: false,
    supplierType: normalized,
    testParamsSample: '{"code":"1234"}',
  };
}

export function getSmsSupplierPreset(supplierType?: string) {
  if (!supplierType) {
    return undefined;
  }
  const normalized = supplierType.trim().toLowerCase();
  return (
    getSmsSupplierPresets().find((item) => item.supplierType === normalized) ??
    buildFallbackSupplierPreset(normalized)
  );
}
