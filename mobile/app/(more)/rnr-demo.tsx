import * as React from 'react';
import { View } from 'react-native';

import { ScreenContainer } from '@/src/components/screen-container';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View className="gap-3">
      <Text variant="h4">{title}</Text>
      {children}
      <Separator className="mt-2" />
    </View>
  );
}

/**
 * Showcase of the React Native Reusables components (imported from
 * @/components/ui/*). This is a review surface — once approved, these replace
 * the hand-rolled primitives in src/components/ui.
 */
export default function RnrDemoScreen() {
  const [value, setValue] = React.useState('');

  return (
    <ScreenContainer contentClassName="gap-6">
      <Text variant="muted">
        Live React Native Reusables components on our token system. Review light & dark, then we
        swap these in for the hand-rolled set.
      </Text>

      <Section title="Typography">
        <Text variant="h1">Heading 1</Text>
        <Text variant="h2">Heading 2</Text>
        <Text variant="h3">Heading 3</Text>
        <Text variant="p">Paragraph — the quick brown fox jumps over the lazy dog.</Text>
        <Text variant="lead">Lead text for intros.</Text>
        <Text variant="large">Large</Text>
        <Text variant="small">Small</Text>
        <Text variant="muted">Muted caption</Text>
      </Section>

      <Section title="Buttons">
        <View className="flex-row flex-wrap gap-3">
          <Button>
            <Text>Default</Text>
          </Button>
          <Button variant="secondary">
            <Text>Secondary</Text>
          </Button>
          <Button variant="destructive">
            <Text>Destructive</Text>
          </Button>
          <Button variant="outline">
            <Text>Outline</Text>
          </Button>
          <Button variant="ghost">
            <Text>Ghost</Text>
          </Button>
          <Button variant="link">
            <Text>Link</Text>
          </Button>
        </View>
        <View className="flex-row flex-wrap items-center gap-3">
          <Button size="sm">
            <Text>Small</Text>
          </Button>
          <Button size="lg">
            <Text>Large</Text>
          </Button>
          <Button disabled>
            <Text>Disabled</Text>
          </Button>
        </View>
      </Section>

      <Section title="Badges">
        <View className="flex-row flex-wrap gap-2">
          <Badge>
            <Text>Default</Text>
          </Badge>
          <Badge variant="secondary">
            <Text>Secondary</Text>
          </Badge>
          <Badge variant="destructive">
            <Text>Destructive</Text>
          </Badge>
          <Badge variant="outline">
            <Text>Outline</Text>
          </Badge>
        </View>
      </Section>

      <Section title="Form">
        <View className="gap-1.5">
          <Label>Email</Label>
          <Input
            placeholder="you@example.com"
            value={value}
            onChangeText={setValue}
            autoCapitalize="none"
            keyboardType="email-address"
          />
        </View>
        <Input editable={false} placeholder="Disabled input" />
      </Section>

      <Section title="Card">
        <Card>
          <CardHeader>
            <CardTitle>Shift summary</CardTitle>
            <CardDescription>Today at Acme Logistics</CardDescription>
          </CardHeader>
          <CardContent>
            <Text>Clocked in at 8:02 AM. Roster: Night dock crew.</Text>
          </CardContent>
          <CardFooter className="gap-3">
            <Button size="sm">
              <Text>Details</Text>
            </Button>
            <Button size="sm" variant="outline">
              <Text>Dismiss</Text>
            </Button>
          </CardFooter>
        </Card>
      </Section>

      <Section title="Avatar">
        <View className="flex-row items-center gap-3">
          <Avatar alt="Worker avatar" className="size-12">
            <AvatarImage source={{ uri: 'https://i.pravatar.cc/100?img=12' }} />
            <AvatarFallback>
              <Text>WK</Text>
            </AvatarFallback>
          </Avatar>
          <Avatar alt="Fallback avatar" className="size-12">
            <AvatarFallback>
              <Text>JD</Text>
            </AvatarFallback>
          </Avatar>
        </View>
      </Section>

      <Section title="Skeleton">
        <View className="gap-2">
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-20 w-full rounded-lg" />
        </View>
      </Section>
    </ScreenContainer>
  );
}
