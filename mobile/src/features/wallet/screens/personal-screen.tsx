import { Stack } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { ScreenContainer } from '@/src/components/screen-container';
import { ErrorState } from '@/src/components/states/error-state';
import { LoadingState } from '@/src/components/states/loading-state';
import { Text } from '@/components/ui/text';
import { DateField } from '@/src/features/wallet/components/date-field';
import { DetailCard, EditRow, ReadRow } from '@/src/features/wallet/components/detail-fields';
import { useProfileDetailsQuery, useUpdateProfileDetails } from '@/src/features/wallet/hooks/use-wallet';
import { haptics } from '@/src/lib/haptics';

type ProfileForm = {
  firstName: string;
  lastName: string;
  phoneNumber: string;
  dateOfBirth: string;
  gender: string;
  address: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
};
const EMPTY: ProfileForm = {
  firstName: '', lastName: '', phoneNumber: '', dateOfBirth: '', gender: '',
  address: '', city: '', state: '', postalCode: '', country: '',
  emergencyContactName: '', emergencyContactPhone: '',
};

function SectionLabel({ children }: { children: string }) {
  return (
    <Text variant="muted" className="px-1 text-xs font-semibold uppercase tracking-wide">
      {children}
    </Text>
  );
}

export default function PersonalScreen() {
  const q = useProfileDetailsQuery();
  const update = useUpdateProfileDetails();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<ProfileForm>(EMPTY);

  const p = q.data;
  const d = p?.detail;

  const startEdit = () => {
    setForm({
      firstName: p?.firstName ?? '',
      lastName: p?.lastName ?? '',
      phoneNumber: d?.phoneNumber ?? '',
      dateOfBirth: d?.dateOfBirth ?? '',
      gender: d?.gender ?? '',
      address: d?.address ?? '',
      city: d?.city ?? '',
      state: d?.state ?? '',
      postalCode: d?.postalCode ?? '',
      country: d?.country ?? '',
      emergencyContactName: d?.emergencyContactName ?? '',
      emergencyContactPhone: d?.emergencyContactPhone ?? '',
    });
    setEditing(true);
  };

  const save = async () => {
    try {
      await update.mutateAsync(form);
      haptics.success();
      setEditing(false);
    } catch (e) {
      haptics.error();
      Alert.alert("Couldn't save", e instanceof Error ? e.message : 'Please try again.');
    }
  };

  const set = (k: keyof ProfileForm) => (v: string) => setForm((prev) => ({ ...prev, [k]: v }));
  const fullName = [p?.firstName, p?.lastName].filter(Boolean).join(' ');

  return (
    <ScreenContainer>
      <Stack.Screen
        options={{
          headerRight: () =>
            q.isPending ? null : editing ? (
              <Pressable onPress={save} disabled={update.isPending} hitSlop={10}>
                <Text className="font-semibold text-brand">{update.isPending ? 'Saving…' : 'Save'}</Text>
              </Pressable>
            ) : (
              <Pressable onPress={startEdit} hitSlop={10}>
                <Text className="font-semibold text-brand">Edit</Text>
              </Pressable>
            ),
        }}
      />

      {q.isPending ? (
        <LoadingState rows={4} />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : editing ? (
        <View className="gap-4">
          <EditRow label="First name" value={form.firstName} onChange={set('firstName')} autoCapitalize="words" />
          <EditRow label="Last name" value={form.lastName} onChange={set('lastName')} autoCapitalize="words" />
          <EditRow label="Phone" value={form.phoneNumber} onChange={set('phoneNumber')} placeholder="+61…" keyboardType="phone-pad" />
          <DateField label="Date of birth" value={form.dateOfBirth} onChange={set('dateOfBirth')} />
          <EditRow label="Gender" value={form.gender} onChange={set('gender')} autoCapitalize="words" />
          <EditRow label="Address" value={form.address} onChange={set('address')} autoCapitalize="words" />
          <EditRow label="City / Suburb" value={form.city} onChange={set('city')} autoCapitalize="words" />
          <EditRow label="State" value={form.state} onChange={set('state')} autoCapitalize="characters" />
          <EditRow label="Postcode" value={form.postalCode} onChange={set('postalCode')} keyboardType="number-pad" maxLength={4} />
          <EditRow label="Country" value={form.country} onChange={set('country')} autoCapitalize="words" />
          <EditRow label="Emergency contact name" value={form.emergencyContactName} onChange={set('emergencyContactName')} autoCapitalize="words" />
          <EditRow label="Emergency contact phone" value={form.emergencyContactPhone} onChange={set('emergencyContactPhone')} keyboardType="phone-pad" />
          <Pressable onPress={() => setEditing(false)} className="self-center py-2 active:opacity-60">
            <Text variant="muted">Cancel</Text>
          </Pressable>
        </View>
      ) : (
        <View className="gap-4">
          <View className="gap-2">
            <SectionLabel>Identity</SectionLabel>
            <DetailCard>
              <ReadRow label="Name" value={fullName} />
              <ReadRow label="Email" value={p?.email} />
            </DetailCard>
          </View>
          <View className="gap-2">
            <SectionLabel>Contact</SectionLabel>
            <DetailCard>
              <ReadRow label="Phone" value={d?.phoneNumber} />
              <ReadRow label="Date of birth" value={d?.dateOfBirth} />
              <ReadRow label="Gender" value={d?.gender} />
            </DetailCard>
          </View>
          <View className="gap-2">
            <SectionLabel>Address</SectionLabel>
            <DetailCard>
              <ReadRow label="Address" value={d?.address} />
              <ReadRow label="City / Suburb" value={d?.city} />
              <ReadRow label="State" value={d?.state} />
              <ReadRow label="Postcode" value={d?.postalCode} />
              <ReadRow label="Country" value={d?.country} />
            </DetailCard>
          </View>
          <View className="gap-2">
            <SectionLabel>Emergency contact</SectionLabel>
            <DetailCard>
              <ReadRow label="Name" value={d?.emergencyContactName} />
              <ReadRow label="Phone" value={d?.emergencyContactPhone} />
            </DetailCard>
          </View>
        </View>
      )}
    </ScreenContainer>
  );
}
