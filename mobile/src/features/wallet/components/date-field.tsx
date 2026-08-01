import DateTimePicker, {
  DateTimePickerAndroid,
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';

import { Label } from '@/components/ui/label';
import { Text } from '@/components/ui/text';

function toISO(d: Date): string {
  return d.toISOString().slice(0, 10); // YYYY-MM-DD
}
function fromISO(s?: string): Date {
  const d = s ? new Date(s) : new Date();
  return Number.isNaN(d.getTime()) ? new Date() : d;
}
function display(s?: string): string {
  if (!s) return 'Select date';
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? s : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** A date field that opens the native picker. Stores value as YYYY-MM-DD. */
export function DateField({
  label,
  value,
  onChange,
  required,
  error,
}: {
  label: string;
  value: string;
  onChange: (iso: string) => void;
  required?: boolean;
  error?: string;
}) {
  const [showIOS, setShowIOS] = useState(false);

  const open = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: fromISO(value),
        mode: 'date',
        onChange: (e: DateTimePickerEvent, d?: Date) => {
          if (e.type === 'set' && d) onChange(toISO(d));
        },
      });
    } else {
      setShowIOS((v) => !v);
    }
  };

  return (
    <View className="gap-1.5">
      <Label>
        {label}
        {required ? ' *' : ''}
      </Label>
      <Pressable
        onPress={open}
        className="h-10 flex-row items-center justify-between rounded-md border border-input bg-background px-3 active:opacity-80">
        <Text className={value ? 'text-base' : 'text-base text-muted-foreground'}>{display(value)}</Text>
        <Ionicons name="calendar-outline" size={18} color="hsl(var(--text-muted))" />
      </Pressable>
      {Platform.OS === 'ios' && showIOS ? (
        <DateTimePicker
          value={fromISO(value)}
          mode="date"
          display="inline"
          onChange={(_e: DateTimePickerEvent, d?: Date) => {
            setShowIOS(false);
            if (d) onChange(toISO(d));
          }}
        />
      ) : null}
      {error ? <Text className="text-xs text-danger">{error}</Text> : null}
    </View>
  );
}
