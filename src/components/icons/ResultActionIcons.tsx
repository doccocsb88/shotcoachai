import {
  Camera,
  CaretLeft,
  CheckCircle,
  CircleDashed,
  DotsThree,
  DownloadSimple,
  FilmStrip,
  ShareNetwork,
  SlidersHorizontal,
  Sparkle,
  X
} from 'phosphor-react-native';

interface IconProps {
  size?: number;
  color: string;
}

export function CameraOutlineIcon({ size = 24, color }: IconProps) {
  return <Camera size={size} color={color} weight="duotone" />;
}

export function DownloadOutlineIcon({ size = 22, color }: IconProps) {
  return <DownloadSimple size={size} color={color} weight="bold" />;
}

export function ChevronLeftIcon({ size = 22, color }: IconProps) {
  return <CaretLeft size={size} color={color} weight="bold" />;
}

export function ShareOutlineIcon({ size = 22, color }: IconProps) {
  return <ShareNetwork size={size} color={color} weight="duotone" />;
}

export function MoreHorizontalIcon({ size = 22, color }: IconProps) {
  return <DotsThree size={size} color={color} weight="bold" />;
}

export function XIcon({ size = 22, color }: IconProps) {
  return <X size={size} color={color} weight="bold" />;
}

export function SparklesIcon({ size = 20, color }: IconProps) {
  return <Sparkle size={size} color={color} weight="duotone" />;
}

export function SlidersIcon({ size = 20, color }: IconProps) {
  return <SlidersHorizontal size={size} color={color} weight="duotone" />;
}

export function DocumentIcon({ size = 20, color }: IconProps) {
  return <FilmStrip size={size} color={color} weight="duotone" />;
}

export function CircleIcon({ size = 22, color }: IconProps) {
  return <CircleDashed size={size} color={color} weight="bold" />;
}

export function CheckCircleIcon({ size = 22, color }: IconProps) {
  return <CheckCircle size={size} color={color} weight="fill" />;
}
