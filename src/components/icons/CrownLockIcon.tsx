import { Crown } from 'phosphor-react-native';

export function CrownLockIcon({ size = 20, color = '#D97706' }: { size?: number; color?: string }) {
  return <Crown size={size} color={color} weight="fill" />;
}
