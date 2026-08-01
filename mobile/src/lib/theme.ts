import { useColorScheme } from 'nativewind';

/**
 * React Navigation (headers, tab bars) cannot consume NativeWind classes or CSS
 * vars, so these MIRROR the design tokens in global.css. If you change a token
 * there, update its twin here. This is the only place raw colors are allowed,
 * and only because the native navigator boundary requires literal strings.
 */
const light = {
  background: 'hsl(210, 20%, 98%)',
  surface: 'hsl(0, 0%, 100%)',
  textPrimary: 'hsl(222, 47%, 11%)',
  textMuted: 'hsl(215, 16%, 42%)',
  border: 'hsl(214, 20%, 88%)',
  brand: 'hsl(222, 89%, 53%)',
  fontRegular: 'PlusJakartaSans_400Regular',
  fontSemiBold: 'PlusJakartaSans_600SemiBold',
  fontBold: 'PlusJakartaSans_700Bold',
};

const dark: typeof light = {
  background: 'hsl(222, 30%, 7%)',
  surface: 'hsl(222, 24%, 11%)',
  textPrimary: 'hsl(210, 20%, 98%)',
  textMuted: 'hsl(215, 16%, 65%)',
  border: 'hsl(222, 18%, 22%)',
  brand: 'hsl(217, 91%, 60%)',
  fontRegular: 'PlusJakartaSans_400Regular',
  fontSemiBold: 'PlusJakartaSans_600SemiBold',
  fontBold: 'PlusJakartaSans_700Bold',
};

export function useNavColors() {
  const { colorScheme } = useColorScheme();
  return colorScheme === 'dark' ? dark : light;
}
