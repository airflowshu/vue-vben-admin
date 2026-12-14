import { $t } from '@vben/locales';

export interface SmsSupplierPreset {
  accent: string;
  accentSoft: string;
  description: string;
  emptyTip: string;
  fieldHints: string[];
  label: string;
  supplierType: string;
}

interface SmsSupplierPresetMeta {
  accent: string;
  accentSoft: string;
  descriptionKey: string;
  fieldHintKeys: string[];
  labelKey: string;
  supplierType: string;
}

const SMS_SUPPLIER_PRESET_METAS: SmsSupplierPresetMeta[] = [
  {
    accent: '#1677ff',
    accentSoft: 'rgb(22 119 255 / 14%)',
    descriptionKey: 'sms.config.suppliers.aliyun.description',
    fieldHintKeys: [
      'sms.config.fieldHints.accessKeyId',
      'sms.config.fieldHints.accessKeySecret',
      'sms.config.fieldHints.signature',
      'sms.config.fieldHints.templateId',
    ],
    labelKey: 'sms.config.suppliers.aliyun.label',
    supplierType: 'aliyun',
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
  },
  {
    accent: '#fa8c16',
    accentSoft: 'rgb(250 140 22 / 14%)',
    descriptionKey: 'sms.config.suppliers.smsbao.description',
    fieldHintKeys: [
      'sms.config.fieldHints.account',
      'sms.config.fieldHints.password',
      'sms.config.fieldHints.signature',
      'sms.config.fieldHints.templateId',
    ],
    labelKey: 'sms.config.suppliers.smsbao.label',
    supplierType: 'smsbao',
  },
  {
    accent: '#eb2f96',
    accentSoft: 'rgb(235 47 150 / 14%)',
    descriptionKey: 'sms.config.suppliers.mengwang.description',
    fieldHintKeys: [
      'sms.config.fieldHints.enterpriseAccount',
      'sms.config.fieldHints.secretKey',
      'sms.config.fieldHints.signature',
      'sms.config.fieldHints.extParams',
    ],
    labelKey: 'sms.config.suppliers.mengwang.label',
    supplierType: 'mengwang',
  },
  {
    accent: '#52c41a',
    accentSoft: 'rgb(82 196 26 / 14%)',
    descriptionKey: 'sms.config.suppliers.yilian.description',
    fieldHintKeys: [
      'sms.config.fieldHints.accessKey',
      'sms.config.fieldHints.secret',
      'sms.config.fieldHints.signature',
      'sms.config.fieldHints.templateId',
    ],
    labelKey: 'sms.config.suppliers.yilian.label',
    supplierType: 'yilian',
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
  },
];

export function getSmsSupplierPresets(): SmsSupplierPreset[] {
  return SMS_SUPPLIER_PRESET_METAS.map((meta) => {
    const label = $t(meta.labelKey);
    return {
      accent: meta.accent,
      accentSoft: meta.accentSoft,
      description: $t(meta.descriptionKey),
      emptyTip: $t('sms.config.supplierEmptyTip', { supplier: label }),
      fieldHints: meta.fieldHintKeys.map((key) => $t(key)),
      label,
      supplierType: meta.supplierType,
    };
  });
}

export function getSmsSupplierPreset(supplierType?: string) {
  if (!supplierType) {
    return undefined;
  }

  return getSmsSupplierPresets().find(
    (item) => item.supplierType === supplierType.toLowerCase(),
  );
}
