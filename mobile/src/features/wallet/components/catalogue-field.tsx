import { View } from 'react-native';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Text } from '@/components/ui/text';
import type { CatalogueField } from '@/src/api/types/wallet';
import { DateField } from './date-field';

export function CatalogueFieldInput({
  field,
  value,
  onChange,
  error,
}: {
  field: CatalogueField;
  value: string;
  onChange: (v: string) => void;
  error?: string;
}) {
  if (field.type === 'date') {
    return <DateField label={field.label} value={value} onChange={onChange} required={field.required} error={error} />;
  }
  return (
    <View className="gap-1.5">
      <Label>
        {field.label}
        {field.required ? ' *' : ''}
      </Label>
      <Input
        value={value}
        onChangeText={onChange}
        placeholder={field.placeholder}
        keyboardType={field.keyboardType === 'numeric' ? 'numeric' : 'default'}
        autoCapitalize={field.autoCapitalize ?? 'sentences'}
        maxLength={field.maxLength}
      />
      {error ? <Text className="text-xs text-danger">{error}</Text> : null}
    </View>
  );
}
