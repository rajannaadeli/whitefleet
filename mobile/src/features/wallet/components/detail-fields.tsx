import { Ionicons } from '@expo/vector-icons';
import { Children, isValidElement, useState, type ReactNode } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Text } from '@/components/ui/text';
import { maskValue } from './wallet-document-card';

/** Card that lays children out as grouped rows with hairline dividers. */
export function DetailCard({ children }: { children: ReactNode }) {
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View className="overflow-hidden rounded-card border border-border bg-card">
      {rows.map((child, i) => (
        <View key={i}>
          {i > 0 ? <View className="h-px bg-border" /> : null}
          {child}
        </View>
      ))}
    </View>
  );
}

/** Read-only row. Sensitive values are masked with a reveal toggle. */
export function ReadRow({
  label,
  value,
  sensitive,
}: {
  label: string;
  value?: string | null;
  sensitive?: boolean;
}) {
  const [revealed, setRevealed] = useState(false);
  const v = (value ?? '').trim();
  return (
    <View className="flex-row items-center justify-between gap-3 px-4 py-3">
      <View className="flex-1 gap-0.5">
        <Text variant="muted" className="text-xs">
          {label}
        </Text>
        <Text className="text-base">{v ? (sensitive && !revealed ? maskValue(v) : v) : '—'}</Text>
      </View>
      {sensitive && v ? (
        <Pressable onPress={() => setRevealed((r) => !r)} hitSlop={10} className="p-1 active:opacity-60">
          <Ionicons name={revealed ? 'eye-off-outline' : 'eye-outline'} size={18} color="hsl(var(--text-muted))" />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Labelled text input for edit mode. */
export function EditRow({
  label,
  value,
  onChange,
  ...props
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
} & Omit<React.ComponentProps<typeof TextInput>, 'value' | 'onChange' | 'onChangeText'>) {
  return (
    <View className="gap-1.5">
      <Label>{label}</Label>
      <Input value={value} onChangeText={onChange} {...props} />
    </View>
  );
}
